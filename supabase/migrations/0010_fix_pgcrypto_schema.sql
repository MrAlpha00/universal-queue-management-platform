-- TokenFlow - fix: pgcrypto functions invisible to SECURITY DEFINER booking functions
-- ============================================================================
-- BUG: confirming a booking failed with
--   "function gen_random_bytes(integer) does not exist"
--
-- ROOT CAUSE: on Supabase, pgcrypto is installed in the `extensions` schema,
-- but the booking functions run with a locked
--   SET search_path = public, pg_temp
-- so the unqualified pgcrypto calls (gen_random_bytes, digest) cannot be
-- resolved at runtime. plpgsql does not resolve them at CREATE time, which
-- is why the migration applied cleanly yet booking failed.
--
-- FIX: schema-qualify every pgcrypto call as extensions.gen_random_bytes(...)
-- / extensions.digest(...) in the four affected functions. Function bodies
-- are otherwise byte-identical to 0002_functions.sql / 0004_admin_functions.sql
-- (also updated in place, together with combined_setup.sql); the
-- SECURITY DEFINER + locked search_path model, 24-byte random references,
-- tfq_ prefix, URL-safe base64 transform and SHA-256 hashing are unchanged,
-- and CREATE OR REPLACE preserves existing EXECUTE grants (0006/0007).
--
-- AFFECTED FUNCTIONS (all pgcrypto call sites in the schema):
--   public._insert_booking_internal  - gen_random_bytes + digest (booking)
--   public.verify_qr                 - digest (QR check-in; was also broken)
--   public.reissue_qr                - gen_random_bytes + digest
--   public.reissue_qr_for_staff      - gen_random_bytes + digest
-- gen_random_uuid() needs no change: it is a core pg_catalog function.
--
-- BEFORE APPLYING: if you want to confirm the installation schema first, run
-- supabase/diagnostics/check_pgcrypto.sql (read-only) in the SQL Editor.
-- The guard block below does this automatically: it installs pgcrypto into
-- `extensions` only if it is genuinely missing, proceeds if it is already
-- there, and aborts with instructions if it lives in some other schema
-- (in that case, change `extensions.` below to the verified schema name).
--
-- APPLY: `supabase db push`, or paste this file into the Supabase SQL Editor.
-- ============================================================================

-- Guard: verify (or install) pgcrypto in the `extensions` schema.
do $$
declare
  v_schema text;
begin
  select n.nspname into v_schema
  from pg_extension e
  join pg_namespace n on n.oid = e.extnamespace
  where e.extname = 'pgcrypto';

  if v_schema is null then
    execute 'create extension pgcrypto with schema extensions';
  elsif v_schema <> 'extensions' then
    raise exception
      'pgcrypto is installed in schema "%", not "extensions". '
      'Run supabase/diagnostics/check_pgcrypto.sql, then replace "extensions." '
      'with "<that schema>." in migration 0010 and re-apply. '
      'No changes were made.',
      v_schema;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- _insert_booking_internal (pgcrypto calls schema-qualified; body otherwise unchanged)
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

-- ---------------------------------------------------------------------------
-- verify_qr (pgcrypto calls schema-qualified; body otherwise unchanged)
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

-- ---------------------------------------------------------------------------
-- reissue_qr (pgcrypto calls schema-qualified; body otherwise unchanged)
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- reissue_qr_for_staff (pgcrypto calls schema-qualified; body otherwise unchanged)
-- ---------------------------------------------------------------------------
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

-- Fail fast if the qualified calls still cannot be resolved (rolls back the
-- whole migration when applied via `supabase db push` / a transaction).
do $$
begin
  perform extensions.gen_random_bytes(1);
  perform extensions.digest('tokenflow-pgcrypto-check', 'sha256');
end $$;
