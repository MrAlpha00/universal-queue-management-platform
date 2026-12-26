import { createAdminClient, createClient } from "@/lib/supabase/server";
import { errors } from "@/lib/errors";
import { requirePlatformAdmin } from "@/services/auth";
import { logAudit } from "@/services/audit";
import type { AuditLog, Branch, NotificationEvent, Organization, Profile, Service } from "@/types/domain";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Strips PostgREST `or()` metacharacters so search text cannot break out. */
export function sanitizeSearchTerm(term: string): string {
  return term.replace(/[%_(),]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
}

function lastNDaysLabels(days: number): string[] {
  const labels: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    labels.push(d.toISOString().slice(0, 10));
  }
  return labels;
}

function bucketByDay(rows: Array<{ created_at: string | null }>, labels: string[]) {
  const counts = new Map(labels.map((label) => [label, 0]));
  for (const row of rows) {
    if (!row.created_at) continue;
    const day = row.created_at.slice(0, 10);
    if (counts.has(day)) counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return labels.map((label) => ({ date: label, count: counts.get(label) ?? 0 }));
}

export type PlatformStats = {
  organizations: number;
  users: number;
  platformAdmins: number;
  appointments: number;
  pending: number;
  rejected: number;
  approved: number;
  suspended: number;
  booked: number;
  completed: number;
  cancelled: number;
  tokens: number;
  notifications: number;
  notificationsSent: number;
  notificationsFailed: number;
  reminders: number;
  trends: {
    organizations: Array<{ date: string; count: number }>;
    users: Array<{ date: string; count: number }>;
    appointments: Array<{ date: string; count: number }>;
  };
};

export async function getPlatformStats(): Promise<PlatformStats> {
  const supabase = await createClient();
  const labels = lastNDaysLabels(30);
  const since = labels[0] ?? new Date().toISOString();
  const headCount = (table: string) =>
    supabase.from(table).select("id", { count: "exact", head: true });

  const [
    orgs, users, platformAdmins, appointments, pending, approved, suspendedOrg, rejected,
    booked, completed, cancelled, tokens, notifications, notifSent, notifFailed,
    reminders, orgTrend, userTrend, apptTrend,
  ] = await Promise.all([
    headCount("organizations"),
    headCount("profiles"),
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("platform_role", "PLATFORM_ADMIN"),
    headCount("appointments"),
    supabase.from("organizations").select("id", { count: "exact", head: true }).eq("status", "PENDING"),
    supabase.from("organizations").select("id", { count: "exact", head: true }).eq("status", "APPROVED"),
    supabase.from("organizations").select("id", { count: "exact", head: true }).eq("status", "SUSPENDED"),
    supabase.from("organizations").select("id", { count: "exact", head: true }).eq("status", "REJECTED"),
    supabase.from("appointments").select("id", { count: "exact", head: true }).eq("status", "BOOKED"),
    supabase.from("appointments").select("id", { count: "exact", head: true }).eq("status", "COMPLETED"),
    supabase.from("appointments").select("id", { count: "exact", head: true }).eq("status", "CANCELLED"),
    headCount("tokens"),
    headCount("notification_events"),
    supabase.from("notification_events").select("id", { count: "exact", head: true }).eq("status", "SENT"),
    supabase.from("notification_events").select("id", { count: "exact", head: true }).eq("status", "FAILED"),
    supabase.from("reminder_events").select("id", { count: "exact", head: true }).eq("status", "SCHEDULED"),
    supabase.from("organizations").select("created_at").gte("created_at", since).limit(10000),
    supabase.from("profiles").select("created_at").gte("created_at", since).limit(10000),
    supabase.from("appointments").select("created_at").gte("created_at", since).limit(10000),
  ]);

  return {
    organizations: orgs.count ?? 0,
    users: users.count ?? 0,
    platformAdmins: platformAdmins.count ?? 0,
    appointments: appointments.count ?? 0,
    pending: pending.count ?? 0,
    approved: approved.count ?? 0,
    suspended: suspendedOrg.count ?? 0,
    rejected: rejected.count ?? 0,
    booked: booked.count ?? 0,
    completed: completed.count ?? 0,
    cancelled: cancelled.count ?? 0,
    tokens: tokens.count ?? 0,
    notifications: notifications.count ?? 0,
    notificationsSent: notifSent.count ?? 0,
    notificationsFailed: notifFailed.count ?? 0,
    reminders: reminders.count ?? 0,
    trends: {
      organizations: bucketByDay((orgTrend.data ?? []) as Array<{ created_at: string }>, labels),
      users: bucketByDay((userTrend.data ?? []) as Array<{ created_at: string }>, labels),
      appointments: bucketByDay((apptTrend.data ?? []) as Array<{ created_at: string }>, labels),
    },
  };
}

export type PlatformOrganizationRow = Organization & {
  owner: Profile | null;
  branches_count: number;
  services_count: number;
  staff_count: number;
  appointments_count: number;
};

export type OrganizationListParams = {
  search?: string;
  status?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
};

const ORG_SORTS: Record<string, { column: "created_at" | "name" | "status"; ascending: boolean }> = {
  created_desc: { column: "created_at", ascending: false },
  created_asc: { column: "created_at", ascending: true },
  name_asc: { column: "name", ascending: true },
  name_desc: { column: "name", ascending: false },
  status_asc: { column: "status", ascending: true },
};

export async function listPlatformOrganizationsPage(params: OrganizationListParams = {}) {
  const supabase = await createClient();
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, params.pageSize ?? 20));
  const sort = ORG_SORTS[params.sort ?? ""] ?? ORG_SORTS.created_desc!;

  let query = supabase
    .from("organizations")
    .select("*, owner:profiles!organizations_owner_id_fkey(id, full_name, email)", { count: "exact" })
    .order(sort.column, { ascending: sort.ascending });

  const term = params.search ? sanitizeSearchTerm(params.search) : "";
  if (term) {
    query = query.or(
      `name.ilike.%${term}%,slug.ilike.%${term}%,email.ilike.%${term}%`,
    );
  }
  if (params.status && ["PENDING", "APPROVED", "SUSPENDED", "REJECTED"].includes(params.status)) {
    query = query.eq("status", params.status);
  }

  const from = (page - 1) * pageSize;
  const { data, error, count } = await query.range(from, from + pageSize - 1);
  if (error) throw error;

  const orgs = (data ?? []) as unknown as PlatformOrganizationRow[];
  const ids = orgs.map((org) => org.id);
  const counts = { branches: new Map<string, number>(), services: new Map<string, number>(), staff: new Map<string, number>(), appointments: new Map<string, number>() };
  if (ids.length) {
    const tally = (map: Map<string, number>, rows: Array<{ org_id: string }>) => {
      for (const row of rows) map.set(row.org_id, (map.get(row.org_id) ?? 0) + 1);
    };
    const [branches, services, members, appointments] = await Promise.all([
      supabase.from("branches").select("org_id").in("org_id", ids),
      supabase.from("services").select("org_id").in("org_id", ids),
      supabase.from("organization_members").select("org_id").in("org_id", ids).eq("membership_status", "ACTIVE"),
      supabase.from("appointments").select("org_id").in("org_id", ids),
    ]);
    tally(counts.branches, (branches.data ?? []) as Array<{ org_id: string }>);
    tally(counts.services, (services.data ?? []) as Array<{ org_id: string }>);
    tally(counts.staff, (members.data ?? []) as Array<{ org_id: string }>);
    tally(counts.appointments, (appointments.data ?? []) as Array<{ org_id: string }>);
  }
  for (const org of orgs) {
    org.branches_count = counts.branches.get(org.id) ?? 0;
    org.services_count = counts.services.get(org.id) ?? 0;
    org.staff_count = counts.staff.get(org.id) ?? 0;
    org.appointments_count = counts.appointments.get(org.id) ?? 0;
  }

  const total = count ?? 0;
  return {
    organizations: orgs,
    total,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/** Lightweight directory for assignment/filter dropdowns (not a data listing). */
export async function listPlatformOrganizationOptions() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .select("id, name, slug, status")
    .order("name", { ascending: true })
    .limit(1000);
  if (error) throw error;
  return (data ?? []) as Array<{ id: string; name: string; slug: string; status: string }>;
}

export async function listPlatformBranchOptions() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("branches")
    .select("id, org_id, name, slug")
    .order("name", { ascending: true })
    .limit(2000);
  if (error) throw error;
  return (data ?? []) as Array<{ id: string; org_id: string; name: string; slug: string }>;
}

export async function getPlatformOrganizationById(id: string) {
  const supabase = await createClient();
  const { data: orgData, error } = await supabase
    .from("organizations")
    .select("*, owner:profiles!organizations_owner_id_fkey(id, full_name, email, phone, avatar_url, platform_role, created_at)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!orgData) return null;
  const org = orgData as unknown as Organization & { owner: Profile | null };

  const [branches, services, members, appointments, audit] = await Promise.all([
    supabase.from("branches").select("*").eq("org_id", id).order("name"),
    supabase.from("services").select("*").eq("org_id", id).order("name"),
    supabase.from("organization_members").select("*").eq("org_id", id).order("created_at"),
    supabase.from("appointments").select("status").eq("org_id", id),
    supabase.from("audit_logs").select("*, actor:profiles(id, full_name, email, avatar_url)").eq("org_id", id).order("created_at", { ascending: false }).limit(50),
  ]);

  const memberRows = (members.data ?? []) as unknown as Array<{
    id: string; user_id: string; role: string; branch_id: string | null; membership_status: string; created_at: string;
  }>;
  let memberProfiles: Profile[] = [];
  if (memberRows.length) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("*")
      .in("id", memberRows.map((m) => m.user_id));
    memberProfiles = (profiles ?? []) as Profile[];
  }
  const profileById = new Map(memberProfiles.map((p) => [p.id, p]));
  const staff = memberRows.map((m) => ({ ...m, profile: profileById.get(m.user_id) ?? null }));

  const statusCounts = new Map<string, number>();
  for (const row of (appointments.data ?? []) as Array<{ status: string }>) {
    statusCounts.set(row.status, (statusCounts.get(row.status) ?? 0) + 1);
  }

  // Who approved/rejected: profiles.approved_by is stored on the org; the
  // audit trail above carries the acting administrator for each change.
  let approvedBy: Profile | null = null;
  const approvedById = (org as Organization & { approved_by?: string | null }).approved_by;
  if (approvedById) {
    const { data: approver } = await supabase.from("profiles").select("*").eq("id", approvedById).maybeSingle();
    approvedBy = (approver as Profile | null) ?? null;
  }

  return {
    org,
    branches: (branches.data ?? []) as Branch[],
    services: (services.data ?? []) as Service[],
    staff,
    appointmentStatusCounts: Object.fromEntries(statusCounts),
    appointmentsTotal: (appointments.data ?? []).length,
    audit: (audit.data ?? []) as unknown as PlatformActivity[],
    approvedBy,
  };
}

export async function findProfileByEmail(email: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("email", email.trim().toLowerCase())
    .maybeSingle();
  if (error) throw error;
  return (data as Profile | null) ?? null;
}

export async function listPlatformOrganizations(search?: string) {
  const supabase = await createClient();
  let query = supabase
    .from("organizations")
    .select("*, owner:profiles!organizations_owner_id_fkey(id, full_name, email)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (search?.trim()) query = query.ilike("name", `%${search.trim()}%`);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as Array<Organization & { owner: Profile | null }>;
}

export type UserListParams = {
  search?: string;
  role?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
};

const USER_SORTS: Record<string, { column: "created_at" | "full_name" | "email"; ascending: boolean }> = {
  created_desc: { column: "created_at", ascending: false },
  created_asc: { column: "created_at", ascending: true },
  name_asc: { column: "full_name", ascending: true },
  email_asc: { column: "email", ascending: true },
};

export type PlatformMembership = {
  user_id: string;
  role: string;
  membership_status?: string;
  branch_id?: string | null;
  org_id: string;
  organizations: { name: string; slug: string; status: string } | null;
};

export async function listPlatformUsersPage(params: UserListParams = {}) {
  const supabase = await createClient();
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, params.pageSize ?? 20));
  const sort = USER_SORTS[params.sort ?? ""] ?? USER_SORTS.created_desc!;

  let query = supabase
    .from("profiles")
    .select("*", { count: "exact" })
    .order(sort.column, { ascending: sort.ascending });

  if (params.role && ["PLATFORM_ADMIN", "USER"].includes(params.role)) {
    query = query.eq("platform_role", params.role);
  }
  const term = params.search ? sanitizeSearchTerm(params.search) : "";
  if (term) query = query.or(`full_name.ilike.%${term}%,email.ilike.%${term}%`);

  const from = (page - 1) * pageSize;
  const { data, error, count } = await query.range(from, from + pageSize - 1);
  if (error) throw error;
  const users = (data ?? []) as Profile[];

  let memberships: PlatformMembership[] = [];
  if (users.length) {
    const { data: memberData } = await supabase
      .from("organization_members")
      .select("user_id, role, membership_status, branch_id, org_id, organizations(name, slug, status)")
      .in("user_id", users.map((u) => u.id));
    memberships = (memberData ?? []) as unknown as PlatformMembership[];
  }

  const total = count ?? 0;
  return {
    users,
    memberships,
    total,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(total / pageSize)),
    platformAdminsTotal: params.role ? null : null,
  };
}

export async function listPlatformUsers(search?: string) {
  const supabase = await createClient();
  let query = supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(300);
  if (search?.trim()) {
    const term = search.trim();
    query = query.or(`full_name.ilike.%${term}%,email.ilike.%${term}%`);
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Profile[];
}

export async function getPlatformUserMemberships() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_members")
    .select("user_id, role, org_id, organizations(name, slug)")
    .limit(2000);
  if (error) throw error;
  return (data ?? []) as unknown as Array<{
    user_id: string;
    role: string;
    org_id: string;
    organizations: { name: string; slug: string } | null;
  }>;
}

/**
 * Suspends or restores a user's sign-in access.
 * Uses the Supabase Auth Admin API (ban_duration) from trusted server code
 * with the service-role client; memberships and history are preserved.
 * The ban takes effect when the user's access token next refreshes.
 */
export async function setUserAccessSuspension(userId: string, suspended: boolean, reason?: string) {
  const session = await requirePlatformAdmin();
  if (suspended && userId === session.userId) {
    throw errors.conflict("You cannot suspend your own sign-in access");
  }
  const supabase = await createClient();
  const { data: targetData, error: targetError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  if (targetError) throw targetError;
  const target = targetData as Profile | null;
  if (!target) throw errors.notFound("User not found");

  if (suspended && target.platform_role === "PLATFORM_ADMIN") {
    const { count } = await supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("platform_role", "PLATFORM_ADMIN");
    if ((count ?? 0) <= 1) {
      throw errors.conflict("Cannot suspend the last platform administrator");
    }
  }

  const admin = createAdminClient();

  // Record the suspension metadata first (migration 0008 columns). If the
  // migration has not been applied yet, fail loudly before banning anyone.
  const { error: profileError } = await admin
    .from("profiles")
    .update({
      access_suspended_at: suspended ? new Date().toISOString() : null,
      access_suspension_reason: suspended ? (reason?.trim() || null) : null,
    })
    .eq("id", userId);
  if (profileError) {
    const missingColumn = /access_suspend/.test(profileError.message) || profileError.code === "42703";
    throw errors.configuration(
      missingColumn
        ? "Account suspension needs migration 0008_platform_admin_controls.sql. Run it in the Supabase SQL editor, then retry."
        : profileError.message,
    );
  }

  const { error: banError } = await admin.auth.admin.updateUserById(userId, {
    ban_duration: suspended ? "87600h" : "none",
  });
  if (banError) {
    // Roll the metadata back so the UI never claims a state that is untrue.
    await admin
      .from("profiles")
      .update({
        access_suspended_at: target.access_suspended_at ?? null,
        access_suspension_reason: target.access_suspension_reason ?? null,
      })
      .eq("id", userId);
    throw new Error(`Supabase Auth rejected the ${suspended ? "suspension" : "restoration"}: ${banError.message}`);
  }

  await logAudit(
    null,
    suspended ? "USER_ACCESS_SUSPENDED" : "USER_ACCESS_RESTORED",
    "profile",
    userId,
    {
      email: target.email,
      platform_role: target.platform_role,
      reason: reason?.trim() || null,
      actor: session.userId,
    },
    session.userId,
  );

  return { ok: true as const, userId, suspended };
}

export type PlatformBookingRow = {
  id: string;
  appointment_date: string;
  start_time: string;
  end_time: string;
  status: string;
  created_at: string;
  org_id: string;
  branch_id: string | null;
  customer_id: string;
  organization: { name: string; slug: string } | null;
  branch: { name: string } | null;
  service: { name: string } | null;
  customer: { full_name: string | null; email: string | null } | null;
  tokens: Array<{ token_number: string; status: string }> | { token_number: string; status: string } | null;
};

export type BookingListParams = {
  query?: string;
  status?: string;
  orgId?: string;
  branchId?: string;
  date?: string;
  page?: number;
  pageSize?: number;
};

export async function listPlatformBookingsPage(params: BookingListParams = {}) {
  const supabase = await createClient();
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, params.pageSize ?? 20));

  let customerIds: string[] | null = null;
  const rawQuery = params.query?.trim() ?? "";
  if (rawQuery && !UUID_RE.test(rawQuery)) {
    const term = sanitizeSearchTerm(rawQuery);
    const { data: matches } = await supabase
      .from("profiles")
      .select("id")
      .ilike("email", `%${term}%`)
      .limit(50);
    customerIds = ((matches ?? []) as Array<{ id: string }>).map((m) => m.id);
    if (!customerIds.length) {
      return { bookings: [] as PlatformBookingRow[], total: 0, page, pageSize, pages: 1 };
    }
  }

  let query = supabase
    .from("appointments")
    .select(
      `id, appointment_date, start_time, end_time, status, created_at, org_id, branch_id, customer_id,
       organization:organizations(name, slug),
       branch:branches(name),
       service:services(name),
       customer:profiles(full_name, email),
       tokens(token_number, status)`,
      { count: "exact" },
    )
    .order("created_at", { ascending: false });

  if (rawQuery && UUID_RE.test(rawQuery)) query = query.eq("id", rawQuery);
  if (customerIds) query = query.in("customer_id", customerIds);
  if (params.status && ["BOOKED", "CHECKED_IN", "IN_PROGRESS", "COMPLETED", "CANCELLED", "RESCHEDULED", "EXPIRED", "NO_SHOW"].includes(params.status)) {
    query = query.eq("status", params.status);
  }
  if (params.orgId && UUID_RE.test(params.orgId)) query = query.eq("org_id", params.orgId);
  if (params.branchId && UUID_RE.test(params.branchId)) query = query.eq("branch_id", params.branchId);
  if (params.date && DATE_RE.test(params.date)) query = query.eq("appointment_date", params.date);

  const from = (page - 1) * pageSize;
  const { data, error, count } = await query.range(from, from + pageSize - 1);
  if (error) throw error;
  const total = count ?? 0;
  return {
    bookings: (data ?? []) as unknown as PlatformBookingRow[],
    total,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function listPlatformBookings(limit = 200, status?: string) {
  const supabase = await createClient();
  let query = supabase
    .from("appointments")
    .select(`
      id, appointment_date, start_time, end_time, status, created_at,
      organization:organizations(name, slug),
      service:services(name),
      customer:profiles(full_name, email)
    `)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (status) query = query.eq("status", status);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as Array<{
    id: string;
    appointment_date: string;
    start_time: string;
    end_time: string;
    status: string;
    created_at: string;
    organization: { name: string; slug: string } | null;
    service: { name: string } | null;
    customer: { full_name: string | null; email: string | null } | null;
  }>;
}

export type PlatformNotification = NotificationEvent & {
  organization: { name: string; slug: string } | null;
};

export async function listPlatformNotifications(limit = 150): Promise<PlatformNotification[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notification_events")
    .select("*, organization:organizations(name, slug)")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as PlatformNotification[];
}

export async function listPlatformNotificationsPage(params: { status?: string; search?: string; page?: number; pageSize?: number } = {}) {
  const supabase = await createClient();
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, params.pageSize ?? 20));
  let query = supabase
    .from("notification_events")
    .select("*, organization:organizations(name, slug)", { count: "exact" })
    .order("created_at", { ascending: false });
  if (params.status && ["QUEUED", "SENT", "FAILED", "SKIPPED"].includes(params.status)) {
    query = query.eq("status", params.status);
  }
  const term = params.search ? sanitizeSearchTerm(params.search) : "";
  if (term) query = query.ilike("recipient", `%${term}%`);
  const from = (page - 1) * pageSize;
  const { data, error, count } = await query.range(from, from + pageSize - 1);
  if (error) throw error;
  const total = count ?? 0;
  return {
    notifications: (data ?? []) as unknown as PlatformNotification[],
    total,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export type PlatformActivity = AuditLog & {
  organization: { name: string; slug: string } | null;
};

export async function listPlatformActivity(limit = 200): Promise<PlatformActivity[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("*, actor:profiles(id, full_name, email, avatar_url), organization:organizations(name, slug)")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as PlatformActivity[];
}

export async function listPlatformActivityPage(params: { search?: string; page?: number; pageSize?: number } = {}) {
  const supabase = await createClient();
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, params.pageSize ?? 30));
  let query = supabase
    .from("audit_logs")
    .select("*, actor:profiles(id, full_name, email, avatar_url), organization:organizations(name, slug)", { count: "exact" })
    .order("created_at", { ascending: false });
  const term = params.search ? sanitizeSearchTerm(params.search) : "";
  if (term) query = query.ilike("action", `%${term}%`);
  const from = (page - 1) * pageSize;
  const { data, error, count } = await query.range(from, from + pageSize - 1);
  if (error) throw error;
  const total = count ?? 0;
  return {
    activity: (data ?? []) as unknown as PlatformActivity[],
    total,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getPlatformSettings() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("platform_settings").select("*").order("key");
  if (error) throw error;
  return (data ?? []) as Array<{ key: string; value: unknown; description: string | null; updated_at: string }>;
}

export async function updatePlatformSetting(key: string, value: unknown) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_platform_setting", {
    p_key: key,
    p_value: value,
  });
  if (error) throw error;
  return { ok: true };
}
