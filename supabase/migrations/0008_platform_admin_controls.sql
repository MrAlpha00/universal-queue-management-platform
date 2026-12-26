-- TokenFlow · Platform Admin Control Center (incremental, additive)
-- ---------------------------------------------------------------------------
-- HOW TO APPLY (manual, production-safe by design — this file is NOT run
-- automatically by the application):
--   1. Open Supabase Dashboard → SQL Editor for the TokenFlow project.
--   2. Paste this entire file and click Run once.
--   3. Verify with the queries in docs/testing.md (RLS + grants section).
-- This migration is additive: it adds columns, one snapshot table and new
-- SECURITY DEFINER functions. It does not alter enums, existing tables'
-- data, or the 0001–0007 functions except set_user_platform_role (replaced
-- below with an added last-administrator guard; signature unchanged).
--
-- New surface (all platform-admin only, all audited):
--   admin_assign_organization_member(...)    assign/change a membership
--   admin_remove_organization_member(...)    remove a membership safely
--   admin_transfer_organization_ownership(...) transactional owner transfer
--   admin_delete_organization(...)           slug-confirmed, snapshot-first
--   platform_audit_snapshots                 deletion snapshots that survive
--                                            organizations cascade deletion
-- Account sign-in suspension itself uses the Supabase Auth Admin API from
-- trusted server code (ban_duration); the two profiles columns below record
-- who suspended access and why, for display in the platform console.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Account access-suspension metadata on profiles
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists access_suspended_at timestamptz,
  add column if not exists access_suspension_reason text;

create index if not exists profiles_platform_role_idx
  on public.profiles (platform_role);

-- ---------------------------------------------------------------------------
-- Deletion snapshots (survive organization cascade deletion)
-- ---------------------------------------------------------------------------
create table if not exists public.platform_audit_snapshots (
  id uuid primary key default gen_random_uuid(),
  -- Deliberately NOT a foreign key: the snapshot must survive deletion of
  -- the organization it describes (audit_logs.org_id cascades instead).
  organization_id uuid not null,
  organization_slug text not null,
  organization_name text not null,
  snapshot jsonb not null default '{}'::jsonb,
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists platform_audit_snapshots_org_idx
  on public.platform_audit_snapshots (organization_id, created_at desc);
create index if not exists platform_audit_snapshots_created_idx
  on public.platform_audit_snapshots (created_at desc);

alter table public.platform_audit_snapshots enable row level security;

drop policy if exists "platform_audit_snapshots_select" on public.platform_audit_snapshots;
create policy "platform_audit_snapshots_select" on public.platform_audit_snapshots
  for select to authenticated using (public.is_platform_admin());

-- No direct client writes: rows are inserted only by admin_delete_organization.
revoke all on public.platform_audit_snapshots from anon, authenticated;
grant select on public.platform_audit_snapshots to authenticated;

-- ---------------------------------------------------------------------------
-- Assign / change an organization membership (platform administrators)
-- ---------------------------------------------------------------------------
create or replace function public.admin_assign_organization_member(
  p_org uuid,
  p_user uuid,
  p_role public.membership_role,
  p_branch uuid default null,
  p_status text default 'ACTIVE'
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_org public.organizations%rowtype;
  v_existing public.organization_members%rowtype;
  v_has_existing boolean := false;
  v_other_owner uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'Only a platform administrator can assign organization members';
  end if;
  if p_status not in ('ACTIVE', 'INACTIVE') then
    raise exception 'Invalid membership status';
  end if;

  -- Lock the organization row so ownership checks stay consistent.
  select * into v_org from public.organizations where id = p_org for update;
  if not found then raise exception 'Organization not found'; end if;

  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'Target user not found. Ask them to register first.';
  end if;

  if p_branch is not null and not exists (
    select 1 from public.branches where id = p_branch and org_id = p_org
  ) then
    raise exception 'Branch does not belong to this organization';
  end if;

  select * into v_existing
  from public.organization_members
  where org_id = p_org and user_id = p_user;
  v_has_existing := found;

  -- Ownership protections: exactly one OWNER, never demote the owner here.
  if v_has_existing and v_existing.role = 'OWNER' and p_role <> 'OWNER' then
    raise exception 'The organization owner cannot be demoted here. Use ownership transfer instead.';
  end if;
  if p_role = 'OWNER' then
    select user_id into v_other_owner
    from public.organization_members
    where org_id = p_org and role = 'OWNER' and user_id <> p_user
    limit 1;
    if found then
      raise exception 'This organization already has an owner. Use ownership transfer instead.';
    end if;
    if v_org.owner_id is not null and v_org.owner_id <> p_user then
      raise exception 'This organization already has an owner. Use ownership transfer instead.';
    end if;
  end if;

  insert into public.organization_members (org_id, user_id, role, branch_id, membership_status)
  values (p_org, p_user, p_role, p_branch, p_status)
  on conflict (org_id, user_id) do update
    set role = excluded.role,
        branch_id = excluded.branch_id,
        membership_status = excluded.membership_status;

  if p_role = 'OWNER' then
    update public.organizations set owner_id = p_user where id = p_org;
  end if;

  perform public.log_audit(
    p_org,
    'MEMBER_ASSIGNED',
    'organization_member',
    p_user::text,
    jsonb_build_object(
      'from_role', case when v_has_existing then v_existing.role::text end,
      'to_role', p_role::text,
      'branch_id', p_branch,
      'membership_status', p_status
    )
  );

  return jsonb_build_object(
    'org_id', p_org, 'user_id', p_user, 'role', p_role::text,
    'branch_id', p_branch, 'membership_status', p_status
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Remove an organization membership (platform administrators)
-- ---------------------------------------------------------------------------
create or replace function public.admin_remove_organization_member(
  p_org uuid,
  p_user uuid
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_org public.organizations%rowtype;
  v_existing public.organization_members%rowtype;
begin
  if not public.is_platform_admin() then
    raise exception 'Only a platform administrator can remove organization members';
  end if;

  select * into v_org from public.organizations where id = p_org for update;
  if not found then raise exception 'Organization not found'; end if;

  select * into v_existing
  from public.organization_members
  where org_id = p_org and user_id = p_user;
  if not found then raise exception 'Membership not found'; end if;

  if v_existing.role = 'OWNER' or v_org.owner_id = p_user then
    raise exception 'The organization owner cannot be removed. Transfer ownership first.';
  end if;

  delete from public.staff_assignments where org_id = p_org and user_id = p_user;
  delete from public.organization_members where org_id = p_org and user_id = p_user;

  perform public.log_audit(
    p_org,
    'MEMBER_REMOVED',
    'organization_member',
    p_user::text,
    jsonb_build_object('role', v_existing.role::text)
  );

  return jsonb_build_object(
    'org_id', p_org, 'user_id', p_user, 'removed_role', v_existing.role::text
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Transfer organization ownership (transactional, platform administrators)
-- ---------------------------------------------------------------------------
create or replace function public.admin_transfer_organization_ownership(
  p_org uuid,
  p_new_owner uuid,
  p_old_owner_role public.membership_role default 'ADMIN'
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_org public.organizations%rowtype;
  v_old_owner uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'Only a platform administrator can transfer ownership';
  end if;
  if p_old_owner_role = 'OWNER' then
    raise exception 'The previous owner cannot keep the OWNER role after transfer';
  end if;

  select * into v_org from public.organizations where id = p_org for update;
  if not found then raise exception 'Organization not found'; end if;

  v_old_owner := v_org.owner_id;
  if v_old_owner is null then
    select user_id into v_old_owner
    from public.organization_members
    where org_id = p_org and role = 'OWNER'
    order by created_at
    limit 1;
  end if;
  if v_old_owner is null then
    raise exception 'Organization has no owner to transfer from';
  end if;
  if p_new_owner = v_old_owner then
    raise exception 'The new owner is already the organization owner';
  end if;
  if not exists (select 1 from public.profiles where id = p_new_owner) then
    raise exception 'Target user not found. Ask them to register first.';
  end if;

  -- Previous owner keeps access at the explicitly selected role.
  insert into public.organization_members (org_id, user_id, role, membership_status)
  values (p_org, v_old_owner, p_old_owner_role, 'ACTIVE')
  on conflict (org_id, user_id) do update
    set role = excluded.role, membership_status = 'ACTIVE';

  -- New owner becomes the single OWNER (branch scoping is preserved).
  insert into public.organization_members (org_id, user_id, role, membership_status)
  values (p_org, p_new_owner, 'OWNER', 'ACTIVE')
  on conflict (org_id, user_id) do update
    set role = 'OWNER', membership_status = 'ACTIVE';

  update public.organizations set owner_id = p_new_owner where id = p_org;

  perform public.log_audit(
    p_org,
    'OWNERSHIP_TRANSFERRED',
    'organization',
    p_org::text,
    jsonb_build_object(
      'from_owner', v_old_owner,
      'to_owner', p_new_owner,
      'previous_owner_role', p_old_owner_role::text
    )
  );

  return jsonb_build_object(
    'org_id', p_org, 'from_owner', v_old_owner, 'to_owner', p_new_owner,
    'previous_owner_role', p_old_owner_role::text
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Protected permanent organization deletion (snapshot first, then cascade)
-- ---------------------------------------------------------------------------
create or replace function public.admin_delete_organization(
  p_org uuid,
  p_slug_confirm text
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_org public.organizations%rowtype;
  v_snapshot jsonb;
  v_snapshot_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'Only a platform administrator can delete organizations';
  end if;

  select * into v_org from public.organizations where id = p_org for update;
  if not found then raise exception 'Organization not found'; end if;

  if p_slug_confirm is null or btrim(p_slug_confirm) <> v_org.slug then
    raise exception 'Confirmation slug does not match this organization';
  end if;
  if v_org.status not in ('SUSPENDED', 'REJECTED') then
    raise exception 'Suspend or reject the organization before permanent deletion';
  end if;

  v_snapshot := jsonb_build_object(
    'organization_id', v_org.id,
    'name', v_org.name,
    'slug', v_org.slug,
    'status', v_org.status::text,
    'owner_id', v_org.owner_id,
    'email', v_org.email,
    'phone', v_org.phone,
    'timezone', v_org.timezone,
    'approved_at', v_org.approved_at,
    'approved_by', v_org.approved_by,
    'created_at', v_org.created_at,
    'settings', v_org.settings,
    'counts', jsonb_build_object(
      'branches', (select count(*) from public.branches where org_id = p_org),
      'services', (select count(*) from public.services where org_id = p_org),
      'members', (select count(*) from public.organization_members where org_id = p_org),
      'appointments', (select count(*) from public.appointments where org_id = p_org),
      'tokens', (select count(*) from public.tokens where org_id = p_org),
      'notifications', (select count(*) from public.notification_events where org_id = p_org)
    ),
    'deleted_by', auth.uid(),
    'deleted_at', now()
  );

  insert into public.platform_audit_snapshots
    (organization_id, organization_slug, organization_name, snapshot, actor_id)
  values (v_org.id, v_org.slug, v_org.name, v_snapshot, auth.uid())
  returning id into v_snapshot_id;

  -- Cascades remove branches, members, services, appointments, tokens,
  -- QR credentials, notifications and org-scoped audit rows. The snapshot
  -- above and the platform-wide audit row below survive by design.
  delete from public.organizations where id = p_org;

  perform public.log_audit(
    null,
    'ORGANIZATION_DELETED',
    'organization',
    p_org::text,
    v_snapshot || jsonb_build_object('snapshot_id', v_snapshot_id)
  );

  return jsonb_build_object(
    'organization_id', p_org, 'slug', v_org.slug, 'snapshot_id', v_snapshot_id
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Harden set_user_platform_role: also block removing the last administrator
-- ---------------------------------------------------------------------------
create or replace function public.set_user_platform_role(
  p_user uuid,
  p_role text
)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old text;
  v_admin_count integer;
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

  if v_old = 'PLATFORM_ADMIN' and p_role <> 'PLATFORM_ADMIN' then
    select count(*) into v_admin_count
    from public.profiles where platform_role = 'PLATFORM_ADMIN';
    if v_admin_count <= 1 then
      raise exception 'Cannot remove the last platform administrator';
    end if;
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

-- ---------------------------------------------------------------------------
-- Grants: authenticated only (each function re-checks platform admin inside).
-- Internal helpers keep the hardened posture from 0006/0007.
-- ---------------------------------------------------------------------------
revoke execute on function public.admin_assign_organization_member(uuid, uuid, public.membership_role, uuid, text) from public, anon;
grant execute on function public.admin_assign_organization_member(uuid, uuid, public.membership_role, uuid, text) to authenticated;

revoke execute on function public.admin_remove_organization_member(uuid, uuid) from public, anon;
grant execute on function public.admin_remove_organization_member(uuid, uuid) to authenticated;

revoke execute on function public.admin_transfer_organization_ownership(uuid, uuid, public.membership_role) from public, anon;
grant execute on function public.admin_transfer_organization_ownership(uuid, uuid, public.membership_role) to authenticated;

revoke execute on function public.admin_delete_organization(uuid, text) from public, anon;
grant execute on function public.admin_delete_organization(uuid, text) to authenticated;

revoke execute on function public.set_user_platform_role(uuid, text) from public, anon;
grant execute on function public.set_user_platform_role(uuid, text) to authenticated;
