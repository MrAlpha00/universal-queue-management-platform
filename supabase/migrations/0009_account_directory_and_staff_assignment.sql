-- TokenFlow · account directory reconciliation & staff assignment lookup
-- ---------------------------------------------------------------------------
-- HOW TO APPLY (manual; this file is NOT run by the application):
--   1. Supabase Dashboard → SQL Editor → paste this file → Run once.
--   2. Apply AFTER 0008_platform_admin_controls.sql (order matters only for
--      readability; the objects here are independent, but 0008 is the
--      platform-admin RPC baseline).
-- Additive & safe: two narrow SECURITY DEFINER functions + indexes.
-- No enums, tables or existing functions are altered; 0001–0008 untouched.
--
-- Why: an organization ADMIN could not look up a not-yet-member account by
-- email because profiles_select (can_view_profile) only exposes own
-- profiles, platform admins, and profiles sharing an appointment. The
-- lookup below is scoped: the caller must be OWNER/ADMIN of the given
-- organization (or a platform administrator), and only id/email/name/
-- profile-exists are returned — never credentials or a directory listing.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Find an assignable TokenFlow account by email (org admins + platform)
-- ---------------------------------------------------------------------------
create or replace function public.find_assignable_user_by_email(
  p_org uuid,
  p_email text
)
returns table (
  user_id uuid,
  email text,
  full_name text,
  profile_exists boolean,
  account_created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_email = '' or position('@' in v_email) = 0 then
    raise exception 'Invalid email';
  end if;

  if not (
    public.is_platform_admin()
    or (p_org is not null and public.is_org_member(
          p_org, array['OWNER', 'ADMIN']::public.membership_role[]))
  ) then
    raise exception 'Only organization administrators or platform administrators can look up accounts for assignment';
  end if;

  return query
  select
    au.id,
    au.email,
    p.full_name,
    p.id is not null,
    au.created_at
  from auth.users au
  left join public.profiles p on p.id = au.id
  where lower(au.email) = v_email
  limit 1;
end;
$$;

revoke execute on function public.find_assignable_user_by_email(uuid, text) from public, anon;
grant execute on function public.find_assignable_user_by_email(uuid, text) to authenticated;

comment on function public.find_assignable_user_by_email(uuid, text) is
  'Org-admin/platform gated email lookup for staff assignment. Returns minimal identity fields only.';

-- ---------------------------------------------------------------------------
-- Backfill a missing public.profiles row from auth.users (idempotent)
-- ---------------------------------------------------------------------------
create or replace function public.backfill_user_profile(
  p_org uuid,
  p_user uuid
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_inserted integer;
begin
  if not (
    public.is_platform_admin()
    or (p_org is not null and public.is_org_member(
          p_org, array['OWNER', 'ADMIN']::public.membership_role[]))
  ) then
    raise exception 'Only organization administrators or platform administrators can initialize profiles';
  end if;

  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'Auth user not found';
  end if;

  insert into public.profiles (id, full_name, email, avatar_url, timezone)
  select
    au.id,
    coalesce(au.raw_user_meta_data ->> 'full_name', au.raw_user_meta_data ->> 'name'),
    au.email,
    au.raw_user_meta_data ->> 'avatar_url',
    coalesce(nullif(au.raw_user_meta_data ->> 'timezone', ''), 'UTC')
  from auth.users au
  where au.id = p_user
  on conflict (id) do update
    set email = coalesce(public.profiles.email, excluded.email),
        full_name = coalesce(public.profiles.full_name, excluded.full_name),
        avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url),
        updated_at = now();
  get diagnostics v_inserted = row_count;

  perform public.log_audit(
    p_org,
    'PROFILE_BACKFILLED',
    'profile',
    p_user::text,
    jsonb_build_object('rows_affected', v_inserted)
  );

  return jsonb_build_object('user_id', p_user, 'profile_ready', true);
end;
$$;

revoke execute on function public.backfill_user_profile(uuid, uuid) from public, anon;
grant execute on function public.backfill_user_profile(uuid, uuid) to authenticated;

comment on function public.backfill_user_profile(uuid, uuid) is
  'Idempotently creates the missing profiles row for an existing auth user, preserving the auth UUID.';

-- ---------------------------------------------------------------------------
-- Indexes for directory / membership / activity query patterns
-- ---------------------------------------------------------------------------
create index if not exists profiles_email_lower_idx
  on public.profiles ((lower(email))) where email is not null;
create index if not exists organization_members_user_status_idx
  on public.organization_members (user_id, membership_status);
create index if not exists organization_members_org_role_idx
  on public.organization_members (org_id, role, membership_status);
create index if not exists appointments_org_created_idx
  on public.appointments (org_id, created_at desc);
create index if not exists audit_logs_actor_created_idx
  on public.audit_logs (actor_id, created_at desc);
create index if not exists audit_logs_entity_idx
  on public.audit_logs (entity_type, entity_id, created_at desc);
