-- ============================================================================
-- TokenFlow - complete database setup (consolidated)
-- ============================================================================
-- Consolidated from supabase/migrations/0001_schema.sql .. 0007_enforce_policies.sql
-- (the repository contains SEVEN migration files; all seven are included).
--
-- HOW TO RUN: paste this entire file into the Supabase SQL Editor of a fresh
-- project and run it once. The whole script executes in a single transaction.
-- It is also safe to re-run on a database where the migrations were already
-- applied: tables/indexes use IF NOT EXISTS, functions use OR REPLACE,
-- triggers and policies are dropped-if-exists and recreated, and the seed
-- insert is ON CONFLICT DO NOTHING.
--
-- ORDER: extension -> enums -> schema (0001) -> core functions (0002,
-- with the 0007 replacements) -> admin/platform functions (0004/0005)
-- -> RLS enablement, table grants and policies (0003) -> function grant
-- hardening (0006 + 0007 grant statements).
--
-- CONFLICTS RESOLVED (later migration replaces earlier, exactly as when the
-- seven files are applied in sequence):
--   * public._next_token_number: the SQL stub "forward declaration" in 0002
--     is dropped; only the real plpgsql implementation is kept.
--   * public.apply_organization_defaults: the 0007 version (adds the
--     allow_public_registration gate) replaces the 0002 version.
--   * public.cancel_booking: the 0007 version (adds the per-service customer
--     cancellation policy) replaces the 0002 version.
--   * EXECUTE grants issued inside 0004/0005 are omitted; the final ACL is
--     produced solely by the 0006/0007 grant blocks at the end of this file,
--     which revoke the default PUBLIC execute and grant explicitly.
--   * 0001's `create trigger` statements gained `drop trigger if exists`
--     guards (the idiom 0002 already uses) for re-runnability.
-- No other statements were changed.
-- ============================================================================

begin;

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.appointment_status as enum (
    'BOOKED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED',
    'CANCELLED', 'RESCHEDULED', 'EXPIRED', 'NO_SHOW'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.organization_status as enum ('PENDING', 'APPROVED', 'SUSPENDED', 'REJECTED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.membership_role as enum ('OWNER', 'ADMIN', 'MANAGER', 'STAFF');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.field_type as enum (
    'TEXT', 'EMAIL', 'PHONE', 'NUMBER', 'TEXTAREA', 'SELECT', 'RADIO', 'CHECKBOX', 'DATE'
  );
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Shared trigger
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Identity & organizations
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  phone text,
  avatar_url text,
  timezone text not null default 'UTC',
  locale text not null default 'en',
  platform_role text not null default 'USER' check (platform_role in ('USER', 'PLATFORM_ADMIN')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete set null,
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  logo_url text,
  website text,
  email text,
  phone text,
  address text,
  timezone text not null default 'UTC',
  status public.organization_status not null default 'PENDING',
  approval_note text,
  settings jsonb not null default '{}'::jsonb,
  approved_at timestamptz,
  approved_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists organizations_updated_at on public.organizations;
create trigger organizations_updated_at before update on public.organizations
  for each row execute function public.set_updated_at();
create index if not exists organizations_status_idx on public.organizations (status);
create index if not exists organizations_owner_idx on public.organizations (owner_id);

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  address text,
  city text,
  phone text,
  email text,
  timezone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, slug)
);
drop trigger if exists branches_updated_at on public.branches;
create trigger branches_updated_at before update on public.branches
  for each row execute function public.set_updated_at();
create index if not exists branches_org_idx on public.branches (org_id);

create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.membership_role not null default 'STAFF',
  branch_id uuid references public.branches(id) on delete set null,
  membership_status text not null default 'ACTIVE' check (membership_status in ('ACTIVE', 'INACTIVE')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, user_id)
);
drop trigger if exists organization_members_updated_at on public.organization_members;
create trigger organization_members_updated_at before update on public.organization_members
  for each row execute function public.set_updated_at();
create index if not exists organization_members_user_idx on public.organization_members (user_id);
create index if not exists organization_members_org_idx on public.organization_members (org_id);

create table if not exists public.staff_assignments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete cascade,
  role public.membership_role not null default 'STAFF',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (org_id, user_id, branch_id)
);
create index if not exists staff_assignments_org_idx on public.staff_assignments (org_id);

-- ---------------------------------------------------------------------------
-- Services, fields & availability
-- ---------------------------------------------------------------------------
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete cascade,
  name text not null,
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  duration_minutes integer not null default 15 check (duration_minutes between 1 and 480),
  buffer_minutes integer not null default 0 check (buffer_minutes between 0 and 240),
  capacity integer not null default 1 check (capacity between 1 and 1000),
  booking_horizon_days integer check (booking_horizon_days between 1 and 365),
  allow_cancellation boolean not null default true,
  cancellation_hours integer not null default 0 check (cancellation_hours >= 0),
  color text not null default 'violet',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, slug)
);
drop trigger if exists services_updated_at on public.services;
create trigger services_updated_at before update on public.services
  for each row execute function public.set_updated_at();
create index if not exists services_org_idx on public.services (org_id);
create index if not exists services_active_idx on public.services (org_id, is_active);

create table if not exists public.service_fields (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  name text not null check (name ~ '^[a-zA-Z][a-zA-Z0-9_]*$'),
  label text not null,
  field_type public.field_type not null default 'TEXT',
  placeholder text,
  help_text text,
  is_required boolean not null default false,
  options jsonb not null default '[]'::jsonb,
  validation jsonb not null default '{}'::jsonb,
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (service_id, name)
);
drop trigger if exists service_fields_updated_at on public.service_fields;
create trigger service_fields_updated_at before update on public.service_fields
  for each row execute function public.set_updated_at();
create index if not exists service_fields_service_idx on public.service_fields (service_id, display_order);

create table if not exists public.working_hours (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete cascade,
  service_id uuid references public.services(id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7), -- 1 = Monday
  open_time time not null,
  close_time time not null,
  break_start time,
  break_end time,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (close_time > open_time)
);
create index if not exists working_hours_scope_idx on public.working_hours (org_id, branch_id, service_id, weekday);

create table if not exists public.schedule_exceptions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete cascade,
  service_id uuid references public.services(id) on delete cascade,
  exception_date date not null,
  exception_type text not null default 'CLOSED' check (exception_type in ('CLOSED', 'HOLIDAY', 'SPECIAL')),
  open_time time,
  close_time time,
  reason text,
  created_at timestamptz not null default now(),
  check (exception_type <> 'SPECIAL' or (open_time is not null and close_time is not null and close_time > open_time))
);
create index if not exists schedule_exceptions_lookup_idx on public.schedule_exceptions (org_id, exception_date);

create table if not exists public.availability_slots (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  slot_date date not null,
  start_time time not null,
  end_time time not null,
  capacity integer not null default 1 check (capacity > 0),
  booked_count integer not null default 0 check (booked_count >= 0),
  status text not null default 'OPEN' check (status in ('OPEN', 'CLOSED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (service_id, branch_id, slot_date, start_time)
);
drop trigger if exists availability_slots_updated_at on public.availability_slots;
create trigger availability_slots_updated_at before update on public.availability_slots
  for each row execute function public.set_updated_at();
create index if not exists availability_slots_lookup_idx
  on public.availability_slots (service_id, branch_id, slot_date, status) include (capacity, booked_count);
create index if not exists availability_slots_org_date_idx on public.availability_slots (org_id, slot_date);

-- ---------------------------------------------------------------------------
-- Appointments & tokens
-- ---------------------------------------------------------------------------
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  slot_id uuid references public.availability_slots(id) on delete set null,
  appointment_date date not null,
  start_time time not null,
  end_time time not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  timezone text not null,
  status public.appointment_status not null default 'BOOKED',
  responses jsonb not null default '{}'::jsonb,
  notes text,
  source text not null default 'ONLINE' check (source in ('ONLINE', 'STAFF', 'WALK_IN')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cancelled_at timestamptz,
  completed_at timestamptz,
  rescheduled_at timestamptz
);
drop trigger if exists appointments_updated_at on public.appointments;
create trigger appointments_updated_at before update on public.appointments
  for each row execute function public.set_updated_at();
create index if not exists appointments_org_date_idx on public.appointments (org_id, appointment_date desc);
create index if not exists appointments_customer_idx on public.appointments (customer_id, created_at desc);
create index if not exists appointments_status_idx on public.appointments (org_id, status, appointment_date);
create index if not exists appointments_service_idx on public.appointments (service_id, appointment_date);
create index if not exists appointments_branch_date_idx on public.appointments (branch_id, appointment_date);
create unique index if not exists appointments_active_dedupe_idx
  on public.appointments (customer_id, service_id, appointment_date)
  where status = 'BOOKED';

create table if not exists public.token_sequences (
  scope_key text not null,
  sequence_date date not null,
  value integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (scope_key, sequence_date)
);

create table if not exists public.tokens (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  appointment_id uuid not null unique references public.appointments(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  appointment_date date not null,
  token_number text not null,
  status public.appointment_status not null default 'BOOKED',
  issued_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, appointment_date, token_number)
);
drop trigger if exists tokens_updated_at on public.tokens;
create trigger tokens_updated_at before update on public.tokens
  for each row execute function public.set_updated_at();
create index if not exists tokens_org_date_idx on public.tokens (org_id, appointment_date desc);
create index if not exists tokens_number_idx on public.tokens (org_id, token_number);

create table if not exists public.qr_credentials (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  token_id uuid not null references public.tokens(id) on delete cascade,
  reference_hash text not null unique,
  expires_at timestamptz not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists qr_credentials_appointment_idx on public.qr_credentials (appointment_id);

create table if not exists public.check_in_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  token_id uuid references public.tokens(id) on delete set null,
  scanned_by uuid references public.profiles(id) on delete set null,
  scan_source text not null check (scan_source in ('CAMERA', 'MANUAL')),
  result text not null check (result in ('CHECKED_IN', 'DUPLICATE', 'INVALID', 'EXPIRED', 'NOT_OPEN', 'CANCELLED')),
  created_at timestamptz not null default now()
);
create index if not exists check_in_events_appointment_idx on public.check_in_events (appointment_id, created_at);

-- ---------------------------------------------------------------------------
-- Notifications, jobs & audit
-- ---------------------------------------------------------------------------
create table if not exists public.reminder_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  notification_type text not null default 'REMINDER',
  offset_minutes integer not null,
  scheduled_for timestamptz not null,
  idempotency_key text not null unique,
  status text not null default 'SCHEDULED' check (status in ('SCHEDULED', 'SENT', 'FAILED', 'CANCELLED', 'SKIPPED')),
  task_id text,
  attempts integer not null default 0,
  sent_at timestamptz,
  error text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists reminder_events_updated_at on public.reminder_events;
create trigger reminder_events_updated_at before update on public.reminder_events
  for each row execute function public.set_updated_at();
create index if not exists reminder_events_appointment_idx on public.reminder_events (appointment_id, status);
create index if not exists reminder_events_due_idx on public.reminder_events (scheduled_for, status);

create table if not exists public.notification_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations(id) on delete cascade,
  appointment_id uuid references public.appointments(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  channel text not null default 'EMAIL',
  event_type text not null,
  recipient text not null,
  subject text,
  status text not null default 'QUEUED' check (status in ('QUEUED', 'SENT', 'FAILED', 'SKIPPED')),
  provider_id text,
  error text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists notification_events_updated_at on public.notification_events;
create trigger notification_events_updated_at before update on public.notification_events
  for each row execute function public.set_updated_at();
create index if not exists notification_events_org_idx on public.notification_events (org_id, created_at desc);
create index if not exists notification_events_status_idx on public.notification_events (status, created_at desc);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_org_idx on public.audit_logs (org_id, created_at desc);
create index if not exists audit_logs_action_idx on public.audit_logs (action, created_at desc);

create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
drop trigger if exists platform_settings_updated_at on public.platform_settings;
create trigger platform_settings_updated_at before update on public.platform_settings
  for each row execute function public.set_updated_at();

insert into public.platform_settings (key, value, description) values
  ('auto_approve_organizations', 'false'::jsonb, 'Automatically approve new organization registrations'),
  ('allow_public_registration', 'true'::jsonb, 'Allow self-service organization registration'),
  ('default_booking_horizon_days', '3'::jsonb, 'Default booking horizon in calendar days'),
  ('maintenance_mode', 'false'::jsonb, 'Temporarily disable public booking')
on conflict (key) do nothing;

-- ============================================================================
-- Core functions: authorization helpers, booking engine, token lifecycle
-- Source: supabase/migrations/0002_functions.sql (with 0007 replacements noted in header)
-- ============================================================================
-- ---------------------------------------------------------------------------
-- Authorization helpers
-- ---------------------------------------------------------------------------
create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.platform_role = 'PLATFORM_ADMIN'
  );
$$;

create or replace function public.is_org_member(
  p_org uuid,
  p_roles public.membership_role[] default null
)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.organization_members m
    where m.org_id = p_org
      and m.user_id = auth.uid()
      and m.membership_status = 'ACTIVE'
      and (p_roles is null or m.role = any(p_roles))
  );
$$;

create or replace function public.org_role(p_org uuid)
returns public.membership_role language sql stable security definer set search_path = public, pg_temp as $$
  select m.role from public.organization_members m
  where m.org_id = p_org and m.user_id = auth.uid() and m.membership_status = 'ACTIVE'
  limit 1;
$$;

create or replace function public.can_view_profile(p_profile uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p_profile = auth.uid()
      or public.is_platform_admin()
      or exists (
        select 1 from public.appointments a
        join public.organization_members m on m.org_id = a.org_id and m.user_id = auth.uid()
        where a.customer_id = p_profile and m.membership_status = 'ACTIVE'
      );
$$;

create or replace function public.setting_bool(p_key text, p_default boolean)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select (value #>> '{}')::boolean from public.platform_settings where key = p_key), p_default);
$$;

create or replace function public.setting_int(p_key text, p_default integer)
returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select (value #>> '{}')::integer from public.platform_settings where key = p_key), p_default);
$$;

create or replace function public.log_audit(
  p_org uuid,
  p_action text,
  p_entity_type text,
  p_entity_id text default null,
  p_details jsonb default '{}'::jsonb
)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.audit_logs (org_id, actor_id, action, entity_type, entity_id, details)
  values (p_org, auth.uid(), p_action, p_entity_type, p_entity_id, p_details);
end;
$$;

-- Read-only helper for the onboarding UI. Returns true unless a platform
-- administrator has explicitly disabled public organization registration.
create or replace function public.organization_registration_open()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select (value #>> '{}')::boolean
     from public.platform_settings
     where key = 'allow_public_registration'),
    true
  );
$$;

-- ---------------------------------------------------------------------------
-- Identity & organization triggers
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.profiles (id, full_name, email, avatar_url, timezone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.email,
    new.raw_user_meta_data ->> 'avatar_url',
    coalesce(new.raw_user_meta_data ->> 'timezone', 'UTC')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.apply_organization_defaults()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.owner_id := coalesce(new.owner_id, auth.uid());
  if auth.uid() is not null and not public.is_platform_admin() then
    if not public.setting_bool('allow_public_registration', true) then
      raise exception 'Organization registration is currently closed';
    end if;
    if public.setting_bool('auto_approve_organizations', false) then
      new.status := 'APPROVED';
      new.approved_at := now();
    else
      new.status := 'PENDING';
    end if;
  end if;
  new.settings := coalesce(new.settings, '{}'::jsonb)
    || jsonb_build_object(
      'booking_horizon_days', coalesce(new.settings -> 'booking_horizon_days', to_jsonb(public.setting_int('default_booking_horizon_days', 3))),
      'token_prefix', coalesce(new.settings -> 'token_prefix', to_jsonb('TK'::text)),
      'checkin_early_minutes', coalesce(new.settings -> 'checkin_early_minutes', to_jsonb(0)),
      'checkin_grace_minutes', coalesce(new.settings -> 'checkin_grace_minutes', to_jsonb(0)),
      'reminder_offsets_minutes', coalesce(new.settings -> 'reminder_offsets_minutes', to_jsonb('[120,90,60,30,10]'::jsonb))
    );
  return new;
end;
$$;

drop trigger if exists organizations_defaults on public.organizations;
create trigger organizations_defaults before insert on public.organizations
  for each row execute function public.apply_organization_defaults();

create or replace function public.after_organization_created()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.owner_id is not null then
    insert into public.organization_members (org_id, user_id, role)
    values (new.id, new.owner_id, 'OWNER')
    on conflict (org_id, user_id) do nothing;
  end if;

  insert into public.branches (org_id, name, slug, timezone)
  values (new.id, 'Main branch', 'main-branch', new.timezone)
  on conflict (org_id, slug) do nothing;

  insert into public.working_hours (org_id, branch_id, weekday, open_time, close_time)
  select new.id, b.id, d.weekday, '09:00'::time, '17:00'::time
  from public.branches b
  cross join (select unnest(array[1,2,3,4,5])::smallint as weekday) d
  where b.org_id = new.id and b.slug = 'main-branch'
  on conflict do nothing;

  perform public.log_audit(new.id, 'ORGANIZATION_CREATED', 'organization', new.id::text,
    jsonb_build_object('name', new.name, 'status', new.status));
  return new;
end;
$$;

drop trigger if exists organizations_after_created on public.organizations;
create trigger organizations_after_created after insert on public.organizations
  for each row execute function public.after_organization_created();

create or replace function public.protect_platform_role()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is not null
     and new.platform_role is distinct from old.platform_role
     and not public.is_platform_admin() then
    raise exception 'Platform roles can only be changed by a platform administrator';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_role on public.profiles;
create trigger profiles_protect_role before update on public.profiles
  for each row execute function public.protect_platform_role();

create or replace function public.protect_organization_status()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is not null
     and new.status is distinct from old.status
     and not public.is_platform_admin() then
    raise exception 'Organization approval status can only be changed by a platform administrator';
  end if;
  return new;
end;
$$;

drop trigger if exists organizations_protect_status on public.organizations;
create trigger organizations_protect_status before update on public.organizations
  for each row execute function public.protect_organization_status();

-- ---------------------------------------------------------------------------
-- Slot generation
-- ---------------------------------------------------------------------------
create or replace function public.generate_slots(
  p_service uuid,
  p_branch uuid,
  p_start_date date,
  p_end_date date
)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_org uuid;
  v_duration integer;
  v_buffer integer;
  v_capacity integer;
  v_day date;
  v_hours record;
  v_exception record;
  v_open time;
  v_close time;
  v_break_start time;
  v_break_end time;
  v_cursor time;
  v_slot_end time;
  v_created integer := 0;
begin
  select s.org_id, s.duration_minutes, s.buffer_minutes, s.capacity
    into v_org, v_duration, v_buffer, v_capacity
  from public.services s where s.id = p_service;
  if not found then raise exception 'Service not found'; end if;

  if p_end_date < p_start_date or (p_end_date - p_start_date) > 366 then
    raise exception 'Invalid slot generation range';
  end if;

  v_day := p_start_date;
  while v_day <= p_end_date loop
    select * into v_exception
    from public.schedule_exceptions e
    where e.org_id = v_org
      and e.exception_date = v_day
      and (e.service_id = p_service or (e.service_id is null and (e.branch_id = p_branch or e.branch_id is null)))
    order by (e.service_id is not null) desc, (e.branch_id is not null) desc
    limit 1;

    if found and v_exception.exception_type in ('CLOSED', 'HOLIDAY') then
      v_day := v_day + 1;
      continue;
    end if;

    select * into v_hours
    from public.working_hours w
    where w.org_id = v_org
      and w.weekday = extract(isodow from v_day)::smallint
      and w.is_active
      and (w.service_id = p_service or w.service_id is null)
      and (w.branch_id = p_branch or w.branch_id is null)
    order by (w.service_id is not null) desc, (w.branch_id is not null) desc
    limit 1;

    if found then
      v_open := v_hours.open_time;
      v_close := v_hours.close_time;
      v_break_start := v_hours.break_start;
      v_break_end := v_hours.break_end;

      if v_exception.exception_type = 'SPECIAL' then
        v_open := v_exception.open_time;
        v_close := v_exception.close_time;
      end if;

      v_cursor := v_open;
      while v_cursor + (v_duration || ' minutes')::interval <= v_close loop
        v_slot_end := v_cursor + (v_duration || ' minutes')::interval;
        if v_break_start is null or v_break_end is null
           or v_cursor >= v_break_end or v_slot_end <= v_break_start then
          insert into public.availability_slots
            (org_id, branch_id, service_id, slot_date, start_time, end_time, capacity, status)
          values (v_org, p_branch, p_service, v_day, v_cursor, v_slot_end, v_capacity, 'OPEN')
          on conflict (service_id, branch_id, slot_date, start_time) do nothing;
          if found then v_created := v_created + 1; end if;
        end if;
        v_cursor := v_cursor + ((v_duration + v_buffer) || ' minutes')::interval;
      end loop;
    end if;

    v_day := v_day + 1;
  end loop;
  return v_created;
end;
$$;


-- ---------------------------------------------------------------------------
-- Internal booking insertion (shared by create + reschedule)
-- ---------------------------------------------------------------------------
create or replace function public._insert_booking_internal(
  p_customer uuid,
  p_service uuid,
  p_branch uuid,
  p_slot_date date,
  p_start_time time,
  p_responses jsonb,
  p_source text default 'ONLINE',
  p_skip_dedupe boolean default false
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_service public.services%rowtype;
  v_org public.organizations%rowtype;
  v_branch uuid;
  v_slot public.availability_slots%rowtype;
  v_tz text;
  v_horizon integer;
  v_local_today date;
  v_start_at timestamptz;
  v_end_at timestamptz;
  v_appointment_id uuid;
  v_token_id uuid;
  v_token_number text;
  v_reference text;
  v_hash text;
  v_field record;
  v_grace integer;
begin
  select * into v_service from public.services where id = p_service;
  if not found or not v_service.is_active then
    raise exception 'This service is not available';
  end if;

  select * into v_org from public.organizations where id = v_service.org_id;
  if not found then raise exception 'Organization not found'; end if;
  if v_org.status <> 'APPROVED'
     and not public.is_org_member(v_org.id, array['OWNER','ADMIN','MANAGER']::public.membership_role[]) then
    raise exception 'This organization is not accepting bookings';
  end if;
  if public.setting_bool('maintenance_mode', false) then
    raise exception 'Booking is temporarily unavailable';
  end if;

  v_tz := coalesce(v_org.settings ->> 'timezone', v_org.timezone, 'UTC');
  v_local_today := (now() at time zone v_tz)::date;
  v_horizon := coalesce(v_service.booking_horizon_days,
                        (v_org.settings ->> 'booking_horizon_days')::integer,
                        public.setting_int('default_booking_horizon_days', 3), 3);

  if p_slot_date < v_local_today or p_slot_date > v_local_today + (v_horizon - 1) then
    raise exception 'The selected date is outside the booking window';
  end if;

  v_branch := p_branch;
  if v_service.branch_id is not null then
    if v_branch is null then v_branch := v_service.branch_id; end if;
    if v_branch <> v_service.branch_id then
      raise exception 'This service is not offered at the selected branch';
    end if;
  end if;
  if v_branch is null then
    select id into v_branch from public.branches
    where org_id = v_org.id and is_active order by created_at limit 1;
    if v_branch is null then raise exception 'No active branch is available'; end if;
  end if;

  perform public.generate_slots(p_service, v_branch, p_slot_date, p_slot_date);

  select * into v_slot
  from public.availability_slots s
  where s.service_id = p_service
    and s.branch_id = v_branch
    and s.slot_date = p_slot_date
    and s.start_time = p_start_time
  for update;
  if not found then raise exception 'That time slot does not exist'; end if;
  if v_slot.status <> 'OPEN' or v_slot.booked_count >= v_slot.capacity then
    raise exception 'That time slot is no longer available';
  end if;

  v_start_at := (p_slot_date + p_start_time) at time zone v_tz;
  v_end_at := v_start_at + (v_service.duration_minutes || ' minutes')::interval;
  if v_start_at <= now() then raise exception 'That time slot has already passed'; end if;

  if not p_skip_dedupe and exists (
    select 1 from public.appointments a
    where a.customer_id = p_customer
      and a.service_id = p_service
      and a.appointment_date = p_slot_date
      and a.status = 'BOOKED'
  ) then
    raise exception 'You already have a booking for this service on that date';
  end if;

  for v_field in
    select f.name, f.label from public.service_fields f
    where f.service_id = p_service and f.is_active and f.is_required
  loop
    if not (coalesce(p_responses, '{}'::jsonb) ? v_field.name)
       or nullif(btrim(coalesce(p_responses ->> v_field.name, '')), '') is null then
      raise exception 'Missing required field: %', v_field.label;
    end if;
  end loop;

  insert into public.appointments (
    org_id, branch_id, service_id, customer_id, slot_id, appointment_date,
    start_time, end_time, start_at, end_at, timezone, status, responses, source
  ) values (
    v_org.id, v_branch, p_service, p_customer, v_slot.id, p_slot_date,
    p_start_time, v_slot.end_time, v_start_at, v_end_at, v_tz, 'BOOKED',
    coalesce(p_responses, '{}'::jsonb), p_source
  ) returning id into v_appointment_id;

  update public.availability_slots
  set booked_count = booked_count + 1
  where id = v_slot.id and booked_count < capacity;

  if not found then
    delete from public.appointments where id = v_appointment_id;
    raise exception 'That time slot is no longer available';
  end if;

  v_token_number := public._next_token_number(p_service, p_slot_date);

  insert into public.tokens (org_id, appointment_id, service_id, appointment_date, token_number, status)
  values (v_org.id, v_appointment_id, p_service, p_slot_date, v_token_number, 'BOOKED')
  returning id into v_token_id;

  v_reference := 'tfq_' || replace(replace(
    replace(encode(extensions.gen_random_bytes(24), 'base64'), '=', ''), '+', '-'), '/', '_');
  v_hash := encode(extensions.digest(v_reference, 'sha256'), 'hex');
  v_grace := coalesce((v_org.settings ->> 'checkin_grace_minutes')::integer, 0);

  insert into public.qr_credentials (org_id, appointment_id, token_id, reference_hash, expires_at)
  values (v_org.id, v_appointment_id, v_token_id, v_hash,
          v_end_at + (v_grace || ' minutes')::interval);

  perform public.log_audit(v_org.id, 'APPOINTMENT_CREATED', 'appointment', v_appointment_id::text,
    jsonb_build_object('service', v_service.name, 'date', p_slot_date, 'token', v_token_number));

  return jsonb_build_object(
    'appointment_id', v_appointment_id,
    'token_id', v_token_id,
    'token_number', v_token_number,
    'qr_reference', v_reference,
    'org_id', v_org.id,
    'org_slug', v_org.slug,
    'org_name', v_org.name,
    'branch_id', v_branch,
    'service_id', p_service,
    'appointment_date', p_slot_date,
    'start_time', v_slot.end_time - (v_service.duration_minutes || ' minutes')::interval,
    'end_time', v_slot.end_time,
    'start_at', v_start_at,
    'end_at', v_end_at,
    'timezone', v_tz
  );
end;
$$;

-- Token number allocation must be created before _insert_booking_internal can call it.
create or replace function public._next_token_number(p_service uuid, p_date date)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prefix text;
  v_seq integer;
begin
  select coalesce(o.settings ->> 'token_prefix', 'TK') into v_prefix
  from public.organizations o join public.services s on s.org_id = o.id
  where s.id = p_service;

  insert into public.token_sequences (scope_key, sequence_date, value)
  values (p_service::text, p_date, 1)
  on conflict (scope_key, sequence_date)
  do update set value = public.token_sequences.value + 1, updated_at = now()
  returning value into v_seq;

  return coalesce(v_prefix, 'TK') || '-' || lpad(v_seq::text, 3, '0');
end;
$$;

-- ---------------------------------------------------------------------------
-- Public booking API
-- ---------------------------------------------------------------------------
create or replace function public.create_booking(
  p_service uuid,
  p_branch uuid,
  p_slot_date date,
  p_start_time time,
  p_responses jsonb default '{}'::jsonb
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_customer uuid := auth.uid();
begin
  if v_customer is null then raise exception 'Authentication is required'; end if;
  return public._insert_booking_internal(v_customer, p_service, p_branch, p_slot_date, p_start_time, p_responses, 'ONLINE', false);
end;
$$;

create or replace function public.cancel_booking(p_appointment uuid, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_user uuid := auth.uid();
  v_app public.appointments%rowtype;
  v_service public.services%rowtype;
  v_is_staff boolean;
begin
  select * into v_app from public.appointments where id = p_appointment;
  if not found then raise exception 'Appointment not found'; end if;

  v_is_staff := public.is_org_member(v_app.org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin();

  if v_app.customer_id <> v_user and not v_is_staff then
    raise exception 'Not authorized to cancel this appointment';
  end if;
  if v_app.status not in ('BOOKED', 'CHECKED_IN') then
    raise exception 'This appointment can no longer be cancelled';
  end if;

  select * into v_service from public.services where id = v_app.service_id;

  if v_app.customer_id = v_user and not v_is_staff then
    if not coalesce(v_service.allow_cancellation, true) then
      raise exception 'This service does not allow customer cancellation';
    end if;
    if coalesce(v_service.cancellation_hours, 0) > 0
       and now() > v_app.start_at - (v_service.cancellation_hours || ' hours')::interval then
      raise exception 'The cancellation window for this appointment has closed';
    end if;
  end if;

  update public.appointments
  set status = 'CANCELLED', cancelled_at = now(), notes = coalesce(p_reason, notes)
  where id = p_appointment;

  update public.tokens set status = 'CANCELLED', updated_at = now() where appointment_id = p_appointment;
  update public.qr_credentials set is_active = false, revoked_at = now() where appointment_id = p_appointment;
  update public.reminder_events set status = 'CANCELLED', updated_at = now()
  where appointment_id = p_appointment and status = 'SCHEDULED';

  if v_app.slot_id is not null then
    update public.availability_slots
    set booked_count = greatest(0, booked_count - 1)
    where id = v_app.slot_id;
  end if;

  perform public.log_audit(v_app.org_id, 'APPOINTMENT_CANCELLED', 'appointment', p_appointment::text,
    jsonb_build_object(
      'reason', p_reason,
      'policy_override', (v_app.customer_id = v_user and v_is_staff)
    ));

  return jsonb_build_object(
    'appointment_id', p_appointment,
    'org_id', v_app.org_id,
    'customer_id', v_app.customer_id,
    'start_at', v_app.start_at,
    'status', 'CANCELLED'
  );
end;
$$;

create or replace function public.reschedule_booking(
  p_appointment uuid,
  p_service uuid,
  p_branch uuid,
  p_slot_date date,
  p_start_time time,
  p_responses jsonb default '{}'::jsonb
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_user uuid := auth.uid();
  v_app public.appointments%rowtype;
  v_new jsonb;
begin
  select * into v_app from public.appointments where id = p_appointment;
  if not found then raise exception 'Appointment not found'; end if;
  if v_app.customer_id <> v_user
     and not public.is_org_member(v_app.org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[]) then
    raise exception 'Not authorized to reschedule this appointment';
  end if;
  if v_app.status not in ('BOOKED', 'CHECKED_IN') then
    raise exception 'This appointment can no longer be rescheduled';
  end if;

  v_new := public._insert_booking_internal(
    v_app.customer_id, p_service, p_branch, p_slot_date, p_start_time,
    coalesce(p_responses, v_app.responses), 'ONLINE', true
  );

  update public.appointments
  set status = 'RESCHEDULED', rescheduled_at = now()
  where id = p_appointment;

  update public.tokens set status = 'RESCHEDULED', updated_at = now() where appointment_id = p_appointment;
  update public.qr_credentials set is_active = false, revoked_at = now() where appointment_id = p_appointment;
  update public.reminder_events set status = 'CANCELLED', updated_at = now()
  where appointment_id = p_appointment and status = 'SCHEDULED';

  if v_app.slot_id is not null then
    update public.availability_slots
    set booked_count = greatest(0, booked_count - 1)
    where id = v_app.slot_id;
  end if;

  perform public.log_audit(v_app.org_id, 'APPOINTMENT_RESCHEDULED', 'appointment', p_appointment::text,
    jsonb_build_object('new_appointment_id', v_new ->> 'appointment_id'));

  return v_new;
end;
$$;

-- ---------------------------------------------------------------------------
-- QR verification & operational status
-- ---------------------------------------------------------------------------
create or replace function public.verify_qr(
  p_reference text,
  p_org_slug text,
  p_branch_id uuid default null,
  p_source text default 'CAMERA'
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_org public.organizations%rowtype;
  v_cred public.qr_credentials%rowtype;
  v_app public.appointments%rowtype;
  v_token public.tokens%rowtype;
  v_customer public.profiles%rowtype;
  v_service public.services%rowtype;
  v_hash text;
  v_early integer;
  v_grace integer;
  v_existing jsonb;
begin
  select * into v_org from public.organizations where slug = p_org_slug;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'INVALID_QR', 'message', 'This QR code is not valid.');
  end if;
  if not public.is_org_member(v_org.id, array['OWNER','ADMIN','MANAGER','STAFF']::public.membership_role[])
     and not public.is_platform_admin() then
    raise exception 'Not authorized to verify tokens for this organization';
  end if;

  v_hash := encode(extensions.digest(coalesce(p_reference, ''), 'sha256'), 'hex');
  select * into v_cred from public.qr_credentials
  where reference_hash = v_hash and is_active;
  if not found then
    perform public.log_audit(v_org.id, 'QR_SCAN_INVALID', 'token', null, jsonb_build_object('source', p_source));
    return jsonb_build_object('ok', false, 'code', 'INVALID_QR', 'message', 'This QR code is not valid.');
  end if;

  select * into v_app from public.appointments where id = v_cred.appointment_id;
  select * into v_token from public.tokens where id = v_cred.token_id;
  if not found or v_app.org_id <> v_org.id then
    return jsonb_build_object('ok', false, 'code', 'WRONG_ORGANIZATION', 'message', 'This token belongs to a different organization.');
  end if;
  if p_branch_id is not null and v_app.branch_id <> p_branch_id then
    return jsonb_build_object('ok', false, 'code', 'WRONG_BRANCH', 'message', 'This token belongs to a different branch.');
  end if;

  select * into v_customer from public.profiles where id = v_app.customer_id;
  select * into v_service from public.services where id = v_app.service_id;

  v_early := coalesce((v_org.settings ->> 'checkin_early_minutes')::integer, 0);
  v_grace := coalesce((v_org.settings ->> 'checkin_grace_minutes')::integer, 0);

  if v_app.status = 'CANCELLED' then
    return jsonb_build_object('ok', false, 'code', 'CANCELLED', 'message', 'This appointment was cancelled.');
  end if;
  if v_app.status = 'RESCHEDULED' then
    return jsonb_build_object('ok', false, 'code', 'RESCHEDULED', 'message', 'This appointment was rescheduled.');
  end if;
  if v_app.status in ('COMPLETED', 'NO_SHOW') then
    return jsonb_build_object('ok', false, 'code', 'TERMINAL', 'message', 'This appointment is already closed.');
  end if;

  if v_app.status in ('CHECKED_IN', 'IN_PROGRESS') then
    select jsonb_build_object(
      'checked_in_at', e.created_at,
      'source', e.scan_source
    ) into v_existing
    from public.check_in_events e
    where e.appointment_id = v_app.id and e.result = 'CHECKED_IN'
    order by e.created_at limit 1;

    insert into public.check_in_events (org_id, appointment_id, token_id, scanned_by, scan_source, result)
    values (v_org.id, v_app.id, v_token.id, auth.uid(),
            case when p_source = 'MANUAL' then 'MANUAL' else 'CAMERA' end, 'DUPLICATE');

    return jsonb_build_object(
      'ok', true, 'duplicate', true,
      'code', 'ALREADY_CHECKED_IN',
      'message', 'Already checked in.',
      'appointment', jsonb_build_object(
        'id', v_app.id,
        'token_number', v_token.token_number,
        'customer_name', v_customer.full_name,
        'service', v_service.name,
        'date', v_app.appointment_date,
        'start_time', v_app.start_time,
        'end_time', v_app.end_time,
        'status', v_app.status,
        'checked_in_at', v_existing ->> 'checked_in_at'
      )
    );
  end if;

  if now() > v_app.end_at + (v_grace || ' minutes')::interval then
    update public.appointments set status = 'EXPIRED', updated_at = now() where id = v_app.id;
    update public.tokens set status = 'EXPIRED', updated_at = now() where id = v_app.id;
    update public.qr_credentials set is_active = false, revoked_at = now() where appointment_id = v_app.id;
    update public.reminder_events set status = 'SKIPPED', updated_at = now()
    where appointment_id = v_app.id and status = 'SCHEDULED';
    insert into public.check_in_events (org_id, appointment_id, token_id, scanned_by, scan_source, result)
    values (v_org.id, v_app.id, v_token.id, auth.uid(),
            case when p_source = 'MANUAL' then 'MANUAL' else 'CAMERA' end, 'EXPIRED');
    perform public.log_audit(v_org.id, 'TOKEN_EXPIRED', 'token', v_token.id::text, jsonb_build_object('appointment_id', v_app.id));
    return jsonb_build_object('ok', false, 'code', 'EXPIRED', 'message', 'This token has expired.');
  end if;

  if now() < v_app.start_at - (v_early || ' minutes')::interval then
    insert into public.check_in_events (org_id, appointment_id, token_id, scanned_by, scan_source, result)
    values (v_org.id, v_app.id, v_token.id, auth.uid(),
            case when p_source = 'MANUAL' then 'MANUAL' else 'CAMERA' end, 'NOT_OPEN');
    return jsonb_build_object('ok', false, 'code', 'NOT_OPEN', 'message', 'Check-in is not open yet.');
  end if;

  update public.appointments set status = 'CHECKED_IN', updated_at = now() where id = v_app.id;
  update public.tokens set status = 'CHECKED_IN', updated_at = now() where id = v_app.id;
  insert into public.check_in_events (org_id, appointment_id, token_id, scanned_by, scan_source, result)
  values (v_org.id, v_app.id, v_token.id, auth.uid(),
          case when p_source = 'MANUAL' then 'MANUAL' else 'CAMERA' end, 'CHECKED_IN');
  perform public.log_audit(v_org.id, 'TOKEN_CHECKED_IN', 'token', v_token.id::text,
    jsonb_build_object('appointment_id', v_app.id, 'source', p_source));

  return jsonb_build_object(
    'ok', true, 'duplicate', false,
    'code', 'CHECKED_IN', 'message', 'Check-in confirmed.',
    'appointment', jsonb_build_object(
      'id', v_app.id,
      'token_number', v_token.token_number,
      'customer_name', v_customer.full_name,
      'customer_email', v_customer.email,
      'service', v_service.name,
      'date', v_app.appointment_date,
      'start_time', v_app.start_time,
      'end_time', v_app.end_time,
      'timezone', v_app.timezone,
      'status', 'CHECKED_IN'
    )
  );
end;
$$;

create or replace function public.update_appointment_status(
  p_appointment uuid,
  p_status public.appointment_status
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_app public.appointments%rowtype;
  v_allowed public.appointment_status[];
begin
  select * into v_app from public.appointments where id = p_appointment;
  if not found then raise exception 'Appointment not found'; end if;
  if not public.is_org_member(v_app.org_id, array['OWNER','ADMIN','MANAGER','STAFF']::public.membership_role[]) then
    raise exception 'Not authorized to update this appointment';
  end if;

  v_allowed := case v_app.status
    when 'BOOKED' then array['CANCELLED','EXPIRED','NO_SHOW']::public.appointment_status[]
    when 'CHECKED_IN' then array['IN_PROGRESS','CANCELLED','NO_SHOW']::public.appointment_status[]
    when 'IN_PROGRESS' then array['COMPLETED','CANCELLED']::public.appointment_status[]
    when 'EXPIRED' then array['NO_SHOW']::public.appointment_status[]
    else array[]::public.appointment_status[]
  end;

  if not (p_status = any(v_allowed)) then
    raise exception 'Invalid status transition from % to %', v_app.status, p_status;
  end if;

  update public.appointments set status = p_status,
    completed_at = case when p_status = 'COMPLETED' then now() else completed_at end,
    updated_at = now()
  where id = p_appointment;
  update public.tokens set status = p_status, updated_at = now() where appointment_id = p_appointment;
  if p_status in ('CANCELLED', 'COMPLETED', 'EXPIRED', 'NO_SHOW', 'RESCHEDULED') then
    update public.qr_credentials set is_active = false, revoked_at = now() where appointment_id = p_appointment;
  end if;
  perform public.log_audit(v_app.org_id, 'APPOINTMENT_STATUS_CHANGED', 'appointment', p_appointment::text,
    jsonb_build_object('from', v_app.status, 'to', p_status));
  return jsonb_build_object('appointment_id', p_appointment, 'status', p_status);
end;
$$;

create or replace function public.expire_stale_tokens(p_org uuid default null)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count integer;
  v_ids uuid[];
begin
  select array_agg(a.id) into v_ids
  from public.appointments a
  join public.organizations o on o.id = a.org_id
  where a.status = 'BOOKED'
    and a.end_at < now() - (coalesce((o.settings ->> 'checkin_grace_minutes')::integer, 0) || ' minutes')::interval
    and (p_org is null or a.org_id = p_org);

  if v_ids is null then return 0; end if;

  update public.appointments set status = 'EXPIRED', updated_at = now() where id = any(v_ids);
  update public.tokens set status = 'EXPIRED', updated_at = now() where appointment_id = any(v_ids);
  update public.qr_credentials set is_active = false, revoked_at = now() where appointment_id = any(v_ids);
  update public.reminder_events set status = 'SKIPPED', updated_at = now()
  where appointment_id = any(v_ids) and status = 'SCHEDULED';

  get diagnostics v_count = row_count;
  return coalesce(array_length(v_ids, 1), 0);
end;
$$;

create or replace function public.reissue_qr(p_appointment uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_app public.appointments%rowtype;
  v_cred public.qr_credentials%rowtype;
  v_ref text;
  v_hash text;
begin
  select * into v_app from public.appointments where id = p_appointment;
  if not found then raise exception 'Appointment not found'; end if;
  if v_app.customer_id <> auth.uid()
     and not public.is_org_member(v_app.org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[]) then
    raise exception 'Not authorized to reissue this QR code';
  end if;
  if v_app.status <> 'BOOKED' then raise exception 'Only active bookings can be reissued'; end if;

  select * into v_cred from public.qr_credentials where appointment_id = p_appointment and is_active limit 1;
  if found then
    update public.qr_credentials set is_active = false, revoked_at = now() where id = v_cred.id;
  end if;

  v_ref := 'tfq_' || replace(replace(
    replace(encode(extensions.gen_random_bytes(24), 'base64'), '=', ''), '+', '-'), '/', '_');
  v_hash := encode(extensions.digest(v_ref, 'sha256'), 'hex');

  insert into public.qr_credentials (org_id, appointment_id, token_id, reference_hash, expires_at)
  select v_app.org_id, v_app.id, t.id, v_hash, v_app.end_at + interval '30 minutes'
  from public.tokens t where t.appointment_id = p_appointment;

  perform public.log_audit(v_app.org_id, 'QR_REISSUED', 'appointment', p_appointment::text, '{}'::jsonb);
  return jsonb_build_object('qr_reference', v_ref, 'appointment_id', p_appointment);
end;
$$;

-- ============================================================================
-- Privileged management RPCs
-- Source: supabase/migrations/0004_admin_functions.sql (early grant moved to final grant section)
-- ============================================================================
-- Public, read-only slot discovery. Generates slots lazily from configured
-- working hours so customers see real availability before the first booking.
create or replace function public.get_available_slots(
  p_service uuid,
  p_branch uuid,
  p_date date
)
returns table (
  id uuid,
  start_time time,
  end_time time,
  capacity integer,
  booked_count integer
)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_org uuid;
  v_status public.organization_status;
  v_active boolean;
  v_tz text;
  v_today date;
  v_horizon integer;
begin
  select s.org_id, s.is_active, o.status,
         coalesce(o.settings ->> 'timezone', o.timezone, 'UTC'),
         coalesce(s.booking_horizon_days, (o.settings ->> 'booking_horizon_days')::integer,
                  public.setting_int('default_booking_horizon_days', 3), 3)
  into v_org, v_active, v_status, v_tz, v_horizon
  from public.services s join public.organizations o on o.id = s.org_id
  where s.id = p_service;

  if not found or not v_active or v_status <> 'APPROVED' then
    return;
  end if;

  v_today := (now() at time zone v_tz)::date;
  if p_date < v_today or p_date > v_today + (v_horizon - 1) then
    return;
  end if;

  perform public.generate_slots(p_service, p_branch, p_date, p_date);

  return query
    select s.id, s.start_time, s.end_time, s.capacity, s.booked_count
    from public.availability_slots s
    where s.service_id = p_service
      and s.branch_id = p_branch
      and s.slot_date = p_date
      and s.status = 'OPEN'
      and s.booked_count < s.capacity
      and (p_date > v_today or s.start_time > (now() at time zone v_tz)::time)
    order by s.start_time;
end;
$$;


create or replace function public.admin_generate_slots(
  p_service uuid,
  p_start_date date,
  p_end_date date
)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_org uuid;
  v_branch uuid;
  v_total integer := 0;
begin
  select s.org_id, s.branch_id into v_org, v_branch from public.services s where s.id = p_service;
  if not found then raise exception 'Service not found'; end if;
  if not public.is_org_member(v_org, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
     and not public.is_platform_admin() then
    raise exception 'Not authorized to manage this schedule';
  end if;

  if v_branch is not null then
    v_total := public.generate_slots(p_service, v_branch, p_start_date, p_end_date);
  else
    select coalesce(sum(public.generate_slots(p_service, b.id, p_start_date, p_end_date)), 0)
    into v_total
    from public.branches b where b.org_id = v_org and b.is_active;
  end if;

  perform public.log_audit(v_org, 'SLOTS_GENERATED', 'service', p_service::text,
    jsonb_build_object('from', p_start_date, 'to', p_end_date, 'count', v_total));
  return v_total;
end;
$$;

create or replace function public.set_organization_status(
  p_org uuid,
  p_status public.organization_status,
  p_note text default null
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old public.organization_status;
begin
  if not public.is_platform_admin() then
    raise exception 'Only a platform administrator can change organization status';
  end if;
  select status into v_old from public.organizations where id = p_org;
  if not found then raise exception 'Organization not found'; end if;

  update public.organizations
  set status = p_status,
      approval_note = coalesce(p_note, approval_note),
      approved_at = case when p_status = 'APPROVED' then now() else approved_at end,
      approved_by = case when p_status = 'APPROVED' then auth.uid() else approved_by end
  where id = p_org;

  perform public.log_audit(p_org, 'ORGANIZATION_STATUS_CHANGED', 'organization', p_org::text,
    jsonb_build_object('from', v_old, 'to', p_status, 'note', p_note));
  return jsonb_build_object('organization_id', p_org, 'status', p_status);
end;
$$;

create or replace function public.admin_expire_tokens(p_org uuid default null)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_org is not null
     and not public.is_org_member(p_org, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
     and not public.is_platform_admin() then
    raise exception 'Not authorized to expire tokens for this organization';
  end if;
  return public.expire_stale_tokens(p_org);
end;
$$;

create or replace function public.reissue_qr_for_staff(p_appointment uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_app public.appointments%rowtype;
  v_ref text;
  v_hash text;
begin
  select * into v_app from public.appointments where id = p_appointment;
  if not found then raise exception 'Appointment not found'; end if;
  if not public.is_org_member(v_app.org_id, array['OWNER','ADMIN','MANAGER','STAFF']::public.membership_role[]) then
    raise exception 'Not authorized to reissue this token';
  end if;
  if v_app.status <> 'BOOKED' then
    raise exception 'Only active bookings can be reissued';
  end if;

  v_ref := 'tfq_' || replace(replace(
    replace(encode(extensions.gen_random_bytes(24), 'base64'), '=', ''), '+', '-'), '/', '_');
  v_hash := encode(extensions.digest(v_ref, 'sha256'), 'hex');

  update public.qr_credentials set is_active = false, revoked_at = now()
  where appointment_id = p_appointment and is_active;

  insert into public.qr_credentials (org_id, appointment_id, token_id, reference_hash, expires_at)
  select v_app.org_id, v_app.id, t.id, v_hash, v_app.end_at + interval '30 minutes'
  from public.tokens t where t.appointment_id = p_appointment;

  perform public.log_audit(v_app.org_id, 'QR_REISSUED', 'appointment', p_appointment::text, '{}'::jsonb);
  return jsonb_build_object('qr_reference', v_ref, 'appointment_id', p_appointment);
end;
$$;

-- ============================================================================
-- Platform console RPCs
-- Source: supabase/migrations/0005_platform_console.sql (early grants moved to final grant section)
-- ============================================================================
-- Platform administrators bypass organization RLS through narrowly scoped,
-- server-authorized functions instead of broad table-level write policies.

create or replace function public.set_user_platform_role(
  p_user uuid,
  p_role text
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old text;
begin
  if not public.is_platform_admin() then
    raise exception 'Only a platform administrator can change platform roles';
  end if;
  if p_role not in ('USER', 'PLATFORM_ADMIN') then
    raise exception 'Invalid platform role';
  end if;
  if p_user = auth.uid() and p_role <> 'PLATFORM_ADMIN' then
    raise exception 'You cannot remove your own platform administrator access';
  end if;

  select platform_role into v_old from public.profiles where id = p_user;
  if not found then
    raise exception 'Profile not found';
  end if;

  update public.profiles set platform_role = p_role where id = p_user;

  perform public.log_audit(
    null,
    'PLATFORM_ROLE_CHANGED',
    'profile',
    p_user::text,
    jsonb_build_object('from', v_old, 'to', p_role)
  );

  return jsonb_build_object('user_id', p_user, 'platform_role', p_role);
end;
$$;


create or replace function public.update_platform_setting(
  p_key text,
  p_value jsonb
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Only a platform administrator can change platform settings';
  end if;

  select value into v_old from public.platform_settings where key = p_key;
  if not found then
    raise exception 'Unknown platform setting: %', p_key;
  end if;

  update public.platform_settings
  set value = p_value, updated_by = auth.uid()
  where key = p_key;

  perform public.log_audit(
    null,
    'PLATFORM_SETTING_CHANGED',
    'platform_setting',
    p_key,
    jsonb_build_object('from', v_old, 'to', p_value)
  );

  return jsonb_build_object('key', p_key, 'value', p_value);
end;
$$;


-- ============================================================================
-- Row level security, table grants and policies
-- Source: supabase/migrations/0003_rls.sql
-- ============================================================================
alter table public.profiles               enable row level security;
alter table public.organizations          enable row level security;
alter table public.branches               enable row level security;
alter table public.organization_members   enable row level security;
alter table public.staff_assignments      enable row level security;
alter table public.services               enable row level security;
alter table public.service_fields         enable row level security;
alter table public.working_hours          enable row level security;
alter table public.schedule_exceptions    enable row level security;
alter table public.availability_slots     enable row level security;
alter table public.appointments           enable row level security;
alter table public.token_sequences        enable row level security;
alter table public.tokens                 enable row level security;
alter table public.qr_credentials         enable row level security;
alter table public.check_in_events        enable row level security;
alter table public.reminder_events        enable row level security;
alter table public.notification_events    enable row level security;
alter table public.audit_logs             enable row level security;
alter table public.platform_settings      enable row level security;

-- ---------------------------------------------------------------------------
-- Grants. Least privilege: public read for discovery, member-only writes.
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, full_name, email, avatar_url, timezone) on public.profiles to authenticated;
grant update (full_name, phone, avatar_url, timezone, locale, updated_at) on public.profiles to authenticated;

grant select on public.organizations, public.branches, public.services,
  public.service_fields, public.working_hours, public.schedule_exceptions,
  public.availability_slots to anon, authenticated;
grant insert, update, delete on public.organizations, public.branches,
  public.service_fields, public.working_hours, public.schedule_exceptions to authenticated;
grant insert, update, delete on public.services to authenticated;

grant select on public.organization_members, public.staff_assignments,
  public.appointments, public.tokens, public.check_in_events,
  public.reminder_events, public.notification_events, public.audit_logs to authenticated;
grant insert, update, delete on public.organization_members, public.staff_assignments to authenticated;

revoke all on public.token_sequences, public.qr_credentials from anon, authenticated;
grant select on public.platform_settings to authenticated;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select to authenticated using (public.can_view_profile(id));

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- Organizations
-- ---------------------------------------------------------------------------
drop policy if exists "organizations_select" on public.organizations;
create policy "organizations_select" on public.organizations
  for select to public using (
    status = 'APPROVED' or public.is_platform_admin() or public.is_org_member(id)
  );

drop policy if exists "organizations_insert" on public.organizations;
create policy "organizations_insert" on public.organizations
  for insert to authenticated with check (auth.uid() is not null);

drop policy if exists "organizations_update" on public.organizations;
create policy "organizations_update" on public.organizations
  for update to authenticated using (
    public.is_org_member(id, array['OWNER','ADMIN']::public.membership_role[])
    or public.is_platform_admin()
  ) with check (
    public.is_org_member(id, array['OWNER','ADMIN']::public.membership_role[])
    or public.is_platform_admin()
  );

drop policy if exists "organizations_delete" on public.organizations;
create policy "organizations_delete" on public.organizations
  for delete to authenticated using (public.is_platform_admin());

-- ---------------------------------------------------------------------------
-- Branches, services and scheduling configuration
-- ---------------------------------------------------------------------------
drop policy if exists "branches_select" on public.branches;
create policy "branches_select" on public.branches
  for select to public using (
    exists (
      select 1 from public.organizations o
      where o.id = org_id and (o.status = 'APPROVED' or public.is_platform_admin() or public.is_org_member(o.id))
    )
  );
drop policy if exists "branches_write" on public.branches;
create policy "branches_write" on public.branches
  for all to authenticated using (
    public.is_org_member(org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin()
  ) with check (
    public.is_org_member(org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin()
  );

drop policy if exists "services_select" on public.services;
create policy "services_select" on public.services
  for select to public using (
    exists (
      select 1 from public.organizations o
      where o.id = org_id and (o.status = 'APPROVED' or public.is_platform_admin() or public.is_org_member(o.id))
    )
  );
drop policy if exists "services_write" on public.services;
create policy "services_write" on public.services
  for all to authenticated using (
    public.is_org_member(org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin()
  ) with check (
    public.is_org_member(org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin()
  );

drop policy if exists "service_fields_select" on public.service_fields;
create policy "service_fields_select" on public.service_fields
  for select to public using (
    exists (
      select 1 from public.organizations o
      where o.id = org_id and (o.status = 'APPROVED' or public.is_platform_admin() or public.is_org_member(o.id))
    )
  );
drop policy if exists "service_fields_write" on public.service_fields;
create policy "service_fields_write" on public.service_fields
  for all to authenticated using (
    public.is_org_member(org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin()
  ) with check (
    public.is_org_member(org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin()
  );

drop policy if exists "working_hours_select" on public.working_hours;
create policy "working_hours_select" on public.working_hours
  for select to public using (
    exists (
      select 1 from public.organizations o
      where o.id = org_id and (o.status = 'APPROVED' or public.is_platform_admin() or public.is_org_member(o.id))
    )
  );
drop policy if exists "working_hours_write" on public.working_hours;
create policy "working_hours_write" on public.working_hours
  for all to authenticated using (
    public.is_org_member(org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin()
  ) with check (
    public.is_org_member(org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin()
  );

drop policy if exists "schedule_exceptions_select" on public.schedule_exceptions;
create policy "schedule_exceptions_select" on public.schedule_exceptions
  for select to public using (
    exists (
      select 1 from public.organizations o
      where o.id = org_id and (o.status = 'APPROVED' or public.is_platform_admin() or public.is_org_member(o.id))
    )
  );
drop policy if exists "schedule_exceptions_write" on public.schedule_exceptions;
create policy "schedule_exceptions_write" on public.schedule_exceptions
  for all to authenticated using (
    public.is_org_member(org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin()
  ) with check (
    public.is_org_member(org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin()
  );

drop policy if exists "availability_slots_select" on public.availability_slots;
create policy "availability_slots_select" on public.availability_slots
  for select to public using (
    exists (
      select 1 from public.organizations o
      where o.id = org_id and (o.status = 'APPROVED' or public.is_platform_admin() or public.is_org_member(o.id))
    )
  );

-- ---------------------------------------------------------------------------
-- Membership & staff
-- ---------------------------------------------------------------------------
drop policy if exists "organization_members_select" on public.organization_members;
create policy "organization_members_select" on public.organization_members
  for select to authenticated using (
    user_id = auth.uid() or public.is_org_member(org_id) or public.is_platform_admin()
  );
drop policy if exists "organization_members_write" on public.organization_members;
create policy "organization_members_write" on public.organization_members
  for all to authenticated using (
    public.is_org_member(org_id, array['OWNER','ADMIN']::public.membership_role[])
    or public.is_platform_admin()
  ) with check (
    public.is_org_member(org_id, array['OWNER','ADMIN']::public.membership_role[])
    or public.is_platform_admin()
  );

drop policy if exists "staff_assignments_select" on public.staff_assignments;
create policy "staff_assignments_select" on public.staff_assignments
  for select to authenticated using (
    user_id = auth.uid() or public.is_org_member(org_id) or public.is_platform_admin()
  );
drop policy if exists "staff_assignments_write" on public.staff_assignments;
create policy "staff_assignments_write" on public.staff_assignments
  for all to authenticated using (
    public.is_org_member(org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin()
  ) with check (
    public.is_org_member(org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin()
  );

-- ---------------------------------------------------------------------------
-- Appointments, tokens and check-ins
-- ---------------------------------------------------------------------------
drop policy if exists "appointments_select" on public.appointments;
create policy "appointments_select" on public.appointments
  for select to authenticated using (
    customer_id = auth.uid()
    or public.is_org_member(org_id)
    or public.is_platform_admin()
  );

drop policy if exists "tokens_select" on public.tokens;
create policy "tokens_select" on public.tokens
  for select to authenticated using (
    exists (
      select 1 from public.appointments a
      where a.id = appointment_id
        and (a.customer_id = auth.uid() or public.is_org_member(a.org_id))
    )
    or public.is_platform_admin()
  );

drop policy if exists "check_in_events_select" on public.check_in_events;
create policy "check_in_events_select" on public.check_in_events
  for select to authenticated using (
    public.is_org_member(org_id) or public.is_platform_admin()
  );

-- ---------------------------------------------------------------------------
-- Operational & platform tables
-- ---------------------------------------------------------------------------
drop policy if exists "reminder_events_select" on public.reminder_events;
create policy "reminder_events_select" on public.reminder_events
  for select to authenticated using (
    public.is_org_member(org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin()
  );

drop policy if exists "notification_events_select" on public.notification_events;
create policy "notification_events_select" on public.notification_events
  for select to authenticated using (
    public.is_org_member(org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin()
  );

drop policy if exists "audit_logs_select" on public.audit_logs;
create policy "audit_logs_select" on public.audit_logs
  for select to authenticated using (
    public.is_org_member(org_id, array['OWNER','ADMIN','MANAGER']::public.membership_role[])
    or public.is_platform_admin()
  );

drop policy if exists "platform_settings_select" on public.platform_settings;
create policy "platform_settings_select" on public.platform_settings
  for select to authenticated using (public.is_platform_admin());

-- ============================================================================
-- Function EXECUTE hardening + final grant surface
-- Source: supabase/migrations/0006_harden_function_grants.sql + grant statements from 0007_enforce_policies.sql
-- ============================================================================
-- TokenFlow · function privilege hardening
-- PostgreSQL grants EXECUTE on new functions to PUBLIC by default. The grants
-- below make the callable surface explicit: browser clients may only invoke the
-- RPCs they actually use, internal helpers are not reachable over PostgREST, and
-- Trigger.dev retains access to the expiration routine through service_role.

-- ---------------------------------------------------------------------------
-- Helper functions used inside RLS policies
-- ---------------------------------------------------------------------------
revoke execute on function public.is_platform_admin() from public;
revoke execute on function public.is_org_member(uuid, public.membership_role[]) from public;
revoke execute on function public.org_role(uuid) from public;
revoke execute on function public.can_view_profile(uuid) from public;

grant execute on function public.is_platform_admin() to anon, authenticated;
grant execute on function public.is_org_member(uuid, public.membership_role[]) to anon, authenticated;
grant execute on function public.org_role(uuid) to authenticated;
grant execute on function public.can_view_profile(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Internal helpers: never callable by API clients
-- ---------------------------------------------------------------------------
revoke execute on function public.setting_bool(text, boolean) from public, anon, authenticated;
revoke execute on function public.setting_int(text, integer) from public, anon, authenticated;
revoke execute on function public.log_audit(uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.generate_slots(uuid, uuid, date, date) from public, anon, authenticated;
revoke execute on function public._next_token_number(uuid, date) from public, anon, authenticated;
revoke execute on function public._insert_booking_internal(uuid, uuid, uuid, date, time, jsonb, text, boolean) from public, anon, authenticated;
revoke execute on function public.expire_stale_tokens(uuid) from public, anon, authenticated;
grant execute on function public.expire_stale_tokens(uuid) to service_role;

-- Trigger-only functions.
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.apply_organization_defaults() from public, anon, authenticated;
revoke execute on function public.after_organization_created() from public, anon, authenticated;
revoke execute on function public.protect_platform_role() from public, anon, authenticated;
revoke execute on function public.protect_organization_status() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Customer and staff RPCs
-- ---------------------------------------------------------------------------
revoke execute on function public.create_booking(uuid, uuid, date, time, jsonb) from public, anon;
revoke execute on function public.cancel_booking(uuid, text) from public, anon;
revoke execute on function public.reschedule_booking(uuid, uuid, uuid, date, time, jsonb) from public, anon;
revoke execute on function public.verify_qr(text, text, uuid, text) from public, anon;
revoke execute on function public.update_appointment_status(uuid, public.appointment_status) from public, anon;
revoke execute on function public.reissue_qr(uuid) from public, anon;
revoke execute on function public.reissue_qr_for_staff(uuid) from public, anon;
revoke execute on function public.admin_generate_slots(uuid, date, date) from public, anon;
revoke execute on function public.admin_expire_tokens(uuid) from public, anon;

grant execute on function public.create_booking(uuid, uuid, date, time, jsonb) to authenticated;
grant execute on function public.cancel_booking(uuid, text) to authenticated;
grant execute on function public.reschedule_booking(uuid, uuid, uuid, date, time, jsonb) to authenticated;
grant execute on function public.verify_qr(text, text, uuid, text) to authenticated;
grant execute on function public.update_appointment_status(uuid, public.appointment_status) to authenticated;
grant execute on function public.reissue_qr(uuid) to authenticated;
grant execute on function public.reissue_qr_for_staff(uuid) to authenticated;
grant execute on function public.admin_generate_slots(uuid, date, date) to authenticated;
grant execute on function public.admin_expire_tokens(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Platform administrator RPCs
-- ---------------------------------------------------------------------------
revoke execute on function public.set_organization_status(uuid, public.organization_status, text) from public, anon;
revoke execute on function public.set_user_platform_role(uuid, text) from public, anon;
revoke execute on function public.update_platform_setting(text, jsonb) from public, anon;

grant execute on function public.set_organization_status(uuid, public.organization_status, text) to authenticated;
grant execute on function public.set_user_platform_role(uuid, text) to authenticated;
grant execute on function public.update_platform_setting(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Public discovery RPC
-- ---------------------------------------------------------------------------
revoke execute on function public.get_available_slots(uuid, uuid, date) from public;
grant execute on function public.get_available_slots(uuid, uuid, date) to anon, authenticated;

-- This is a read-only boolean used by the sign-up screen before authentication,
-- so anonymous clients may call it. It exposes no tenant data.
revoke execute on function public.organization_registration_open() from public;
grant execute on function public.organization_registration_open() to anon, authenticated;

-- Replacing a function preserves its ACL, but make the intended surface
-- explicit for fresh databases and future readers.
revoke execute on function public.cancel_booking(uuid, text) from public, anon;
grant execute on function public.cancel_booking(uuid, text) to authenticated;

commit;

-- ============================================================================
-- Optional verification queries (run manually after setup):
--   select count(*) from public.platform_settings;            -- expect 4
--   select proname, prosecdef from pg_proc
--     where pronamespace = 'public'::regnamespace order by proname;
--   select tablename, policyname from pg_policies
--     where schemaname = 'public' order by tablename, policyname;
-- First platform administrator (after signing up through the app):
--   update public.profiles set platform_role = 'PLATFORM_ADMIN'
--   where email = 'you@example.com';
-- ============================================================================
