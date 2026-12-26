"use server";

import { revalidatePath } from "next/cache";
import { z, ZodError } from "zod";
import { createClient } from "@/lib/supabase/server";
import { AppError } from "@/lib/errors";
import { getOrgContext } from "@/services/auth";
import { generateScheduleSlots } from "@/services/availability";
import { updateAppointmentStatus } from "@/services/bookings";
import { logAudit } from "@/services/audit";
import { slugify } from "@/lib/utils";
import type { MembershipRole } from "@/config/constants";

/**
 * Server Actions return result objects instead of throwing.
 *
 * In production, Next.js redacts thrown Server Action errors and the client
 * only receives a minified React digest (e.g. "Minified React error #441"),
 * which is what used to be displayed verbatim in dialogs. Returning
 * `{ ok: false, error }` keeps human-readable, sanitized messages intact.
 * Unexpected failures are logged server-side with the operation name.
 */
export type ManageActionResult<T extends object = Record<string, never>> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

function toManageError(operation: string, error: unknown): { ok: false; error: string } {
  console.error(`[TokenFlow manage-action] ${operation} failed`, error);
  if (error instanceof AppError) return { ok: false, error: error.message };
  if (error instanceof ZodError) {
    return { ok: false, error: error.issues[0]?.message ?? "Please check the information provided" };
  }
  // Supabase/PostgREST errors carry curated messages from our RPCs and
  // constraints; surface the message but never a stack trace.
  if (error && typeof error === "object" && "message" in error && typeof (error as { message: unknown }).message === "string") {
    return { ok: false, error: (error as { message: string }).message };
  }
  if (error instanceof Error) return { ok: false, error: error.message };
  return { ok: false, error: "Something went wrong. Please try again." };
}

async function revalidateOrg(orgSlug: string) {
  revalidatePath(`/manage/${orgSlug}`, "layout");
}

const orgProfileSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional().default(""),
  website: z.string().trim().url().optional().or(z.literal("")).default(""),
  email: z.string().trim().email().optional().or(z.literal("")).default(""),
  phone: z.string().trim().max(40).optional().default(""),
  address: z.string().trim().max(300).optional().default(""),
  timezone: z.string().trim().min(1).max(100),
  logoUrl: z.string().trim().url().optional().or(z.literal("")).default(""),
});

export async function updateOrgProfile(orgSlug: string, input: z.input<typeof orgProfileSchema>): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "ADMIN");
    const values = orgProfileSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase
      .from("organizations")
      .update({
        name: values.name,
        description: values.description || null,
        website: values.website || null,
        email: values.email || null,
        phone: values.phone || null,
        address: values.address || null,
        timezone: values.timezone,
        logo_url: values.logoUrl || null,
      })
      .eq("id", org.id);
    if (error) throw error;
    await logAudit(org.id, "ORGANIZATION_UPDATED", "organization", org.id, { fields: Object.keys(values) }, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("updateOrgProfile", error);
  }
}

const settingsSchema = z.object({
  bookingHorizonDays: z.coerce.number().int().min(1).max(365),
  tokenPrefix: z.string().trim().min(1).max(6),
  checkinEarlyMinutes: z.coerce.number().int().min(0).max(240),
  checkinGraceMinutes: z.coerce.number().int().min(0).max(240),
  reminderOffsets: z.string().trim(),
});

export async function updateOrgSettings(orgSlug: string, input: z.input<typeof settingsSchema>): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "ADMIN");
    const values = settingsSchema.parse(input);
    const offsets = values.reminderOffsets
      .split(",")
      .map((value) => Number(value.trim()))
      .filter((value) => Number.isFinite(value) && value > 0)
      .slice(0, 6);
    const supabase = await createClient();
    const { error } = await supabase
      .from("organizations")
      .update({
        settings: {
          ...(org.settings ?? {}),
          booking_horizon_days: values.bookingHorizonDays,
          token_prefix: values.tokenPrefix.toUpperCase(),
          checkin_early_minutes: values.checkinEarlyMinutes,
          checkin_grace_minutes: values.checkinGraceMinutes,
          reminder_offsets_minutes: offsets.length ? offsets : [60],
          timezone: org.timezone,
        },
      })
      .eq("id", org.id);
    if (error) throw error;
    await logAudit(org.id, "ORGANIZATION_SETTINGS_UPDATED", "organization", org.id, { fields: Object.keys(values) }, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("updateOrgSettings", error);
  }
}

// ---------------------------------------------------------------------------
// Branches
// ---------------------------------------------------------------------------
const branchSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().max(120).optional().default(""),
  address: z.string().trim().max(300).optional().default(""),
  city: z.string().trim().max(120).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  email: z.string().trim().email().optional().or(z.literal("")).default(""),
  timezone: z.string().trim().max(100).optional().default(""),
});

export async function saveBranch(orgSlug: string, branchId: string | null, input: z.input<typeof branchSchema>): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "MANAGER");
    const values = branchSchema.parse(input);
    const supabase = await createClient();
    const payload = {
      org_id: org.id,
      name: values.name,
      slug: slugify(values.slug || values.name),
      address: values.address || null,
      city: values.city || null,
      phone: values.phone || null,
      email: values.email || null,
      timezone: values.timezone || null,
    };
    const result = branchId
      ? await supabase.from("branches").update(payload).eq("id", branchId).eq("org_id", org.id)
      : await supabase.from("branches").insert(payload);
    if (result.error) {
      if (result.error.code === "23505") return { ok: false, error: "That branch slug is already in use" };
      throw result.error;
    }
    await logAudit(org.id, branchId ? "BRANCH_UPDATED" : "BRANCH_CREATED", "branch", branchId ?? values.name, {}, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("saveBranch", error);
  }
}

export async function toggleBranch(orgSlug: string, branchId: string, isActive: boolean): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "MANAGER");
    const supabase = await createClient();
    const { error } = await supabase
      .from("branches")
      .update({ is_active: isActive })
      .eq("id", branchId)
      .eq("org_id", org.id);
    if (error) throw error;
    await logAudit(org.id, isActive ? "BRANCH_ACTIVATED" : "BRANCH_DEACTIVATED", "branch", branchId, {}, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("toggleBranch", error);
  }
}

// ---------------------------------------------------------------------------
// Services & fields
// ---------------------------------------------------------------------------
const serviceSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().max(120).optional().default(""),
  description: z.string().trim().max(2000).optional().default(""),
  branchId: z.string().uuid().optional().or(z.literal("")).default(""),
  durationMinutes: z.coerce.number().int().min(1).max(480),
  bufferMinutes: z.coerce.number().int().min(0).max(240),
  capacity: z.coerce.number().int().min(1).max(1000),
  bookingHorizonDays: z.coerce.number().int().min(1).max(365).optional(),
  allowCancellation: z.boolean().default(true),
  cancellationHours: z.coerce.number().int().min(0).max(720),
  color: z.string().trim().min(1).max(40),
  isActive: z.boolean().default(true),
});

export async function saveService(orgSlug: string, serviceId: string | null, input: z.input<typeof serviceSchema>): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "MANAGER");
    const values = serviceSchema.parse(input);
    const supabase = await createClient();
    const payload = {
      org_id: org.id,
      name: values.name,
      slug: slugify(values.slug || values.name),
      description: values.description || null,
      branch_id: values.branchId || null,
      duration_minutes: values.durationMinutes,
      buffer_minutes: values.bufferMinutes,
      capacity: values.capacity,
      booking_horizon_days: values.bookingHorizonDays ?? null,
      allow_cancellation: values.allowCancellation,
      cancellation_hours: values.cancellationHours,
      color: values.color,
      is_active: values.isActive,
    };
    const result = serviceId
      ? await supabase.from("services").update(payload).eq("id", serviceId).eq("org_id", org.id)
      : await supabase.from("services").insert(payload);
    if (result.error) {
      if (result.error.code === "23505") return { ok: false, error: "A service with that slug already exists" };
      throw result.error;
    }
    await logAudit(org.id, serviceId ? "SERVICE_UPDATED" : "SERVICE_CREATED", "service", serviceId ?? values.name, {}, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("saveService", error);
  }
}

export async function toggleService(orgSlug: string, serviceId: string, isActive: boolean): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "MANAGER");
    const supabase = await createClient();
    const { error } = await supabase
      .from("services")
      .update({ is_active: isActive })
      .eq("id", serviceId)
      .eq("org_id", org.id);
    if (error) throw error;
    await logAudit(org.id, isActive ? "SERVICE_ACTIVATED" : "SERVICE_PAUSED", "service", serviceId, {}, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("toggleService", error);
  }
}

const fieldSchema = z.object({
  serviceId: z.string().uuid(),
  name: z.string().trim().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, "Use letters, numbers and underscores"),
  label: z.string().trim().min(1).max(120),
  fieldType: z.enum(["TEXT", "EMAIL", "PHONE", "NUMBER", "TEXTAREA", "SELECT", "RADIO", "CHECKBOX", "DATE"]),
  placeholder: z.string().trim().optional().default(""),
  helpText: z.string().trim().optional().default(""),
  isRequired: z.boolean().default(false),
  options: z.string().trim().optional().default(""),
  displayOrder: z.coerce.number().int().min(0).max(100).default(0),
});

export async function addServiceField(orgSlug: string, input: z.input<typeof fieldSchema>): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "MANAGER");
    const values = fieldSchema.parse(input);
    const supabase = await createClient();
    const { data: service } = await supabase
      .from("services")
      .select("id, org_id")
      .eq("id", values.serviceId)
      .eq("org_id", org.id)
      .maybeSingle();
    if (!service) return { ok: false, error: "Service not found in this organization" };
    const options = values.options
      ? values.options.split("\n").map((line) => line.trim()).filter(Boolean)
      : [];
    const { error } = await supabase.from("service_fields").insert({
      org_id: org.id,
      service_id: values.serviceId,
      name: values.name,
      label: values.label,
      field_type: values.fieldType,
      placeholder: values.placeholder || null,
      help_text: values.helpText || null,
      is_required: values.isRequired,
      options,
      display_order: values.displayOrder,
    });
    if (error) {
      if (error.code === "23505") return { ok: false, error: "A field with that key already exists for this service" };
      throw error;
    }
    await logAudit(org.id, "SERVICE_FIELD_CREATED", "service", values.serviceId, {}, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("addServiceField", error);
  }
}

export async function deleteServiceField(orgSlug: string, fieldId: string): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "MANAGER");
    const supabase = await createClient();
    const { error } = await supabase
      .from("service_fields")
      .delete()
      .eq("id", fieldId)
      .eq("org_id", org.id);
    if (error) throw error;
    await logAudit(org.id, "SERVICE_FIELD_DELETED", "service_field", fieldId, {}, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("deleteServiceField", error);
  }
}

// ---------------------------------------------------------------------------
// Schedules
// ---------------------------------------------------------------------------
const workingHourSchema = z.object({
  weekday: z.coerce.number().int().min(1).max(7),
  openTime: z.string().regex(/^\d{2}:\d{2}$/),
  closeTime: z.string().regex(/^\d{2}:\d{2}$/),
  breakStart: z.string().trim().optional().default(""),
  breakEnd: z.string().trim().optional().default(""),
  serviceId: z.string().uuid().optional().or(z.literal("")).default(""),
  branchId: z.string().uuid().optional().or(z.literal("")).default(""),
});

export async function saveWorkingHours(orgSlug: string, rows: z.input<typeof workingHourSchema>[]): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "MANAGER");
    if (!Array.isArray(rows)) return { ok: false, error: "Working hours must be a list of days" };
    const values = rows.map((row) => workingHourSchema.parse(row));
    const supabase = await createClient();
    await supabase.from("working_hours").delete().eq("org_id", org.id);
    if (values.length) {
      const { error } = await supabase.from("working_hours").insert(
        values.map((row) => ({
          org_id: org.id,
          weekday: row.weekday,
          open_time: row.openTime,
          close_time: row.closeTime,
          break_start: row.breakStart || null,
          break_end: row.breakEnd || null,
          service_id: row.serviceId || null,
          branch_id: row.branchId || null,
        })),
      );
      if (error) throw error;
    }
    await logAudit(org.id, "WORKING_HOURS_UPDATED", "organization", org.id, { days: values.length }, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("saveWorkingHours", error);
  }
}

const exceptionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  type: z.enum(["CLOSED", "HOLIDAY", "SPECIAL"]),
  openTime: z.string().trim().optional().default(""),
  closeTime: z.string().trim().optional().default(""),
  reason: z.string().trim().max(200).optional().default(""),
});

export async function addScheduleException(orgSlug: string, input: z.input<typeof exceptionSchema>): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "MANAGER");
    const values = exceptionSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.from("schedule_exceptions").insert({
      org_id: org.id,
      exception_date: values.date,
      exception_type: values.type,
      open_time: values.type === "SPECIAL" ? values.openTime || null : null,
      close_time: values.type === "SPECIAL" ? values.closeTime || null : null,
      reason: values.reason || null,
    });
    if (error) throw error;
    await logAudit(org.id, "SCHEDULE_EXCEPTION_ADDED", "schedule_exception", values.date, {}, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("addScheduleException", error);
  }
}

export async function deleteScheduleException(orgSlug: string, exceptionId: string): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "MANAGER");
    const supabase = await createClient();
    const { error } = await supabase.from("schedule_exceptions").delete().eq("id", exceptionId).eq("org_id", org.id);
    if (error) throw error;
    await logAudit(org.id, "SCHEDULE_EXCEPTION_DELETED", "schedule_exception", exceptionId, {}, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("deleteScheduleException", error);
  }
}

export async function generateSlots(orgSlug: string, serviceId: string, from: string, to: string): Promise<ManageActionResult<{ count: number }>> {
  try {
    const { org } = await getOrgContext(orgSlug, "MANAGER");
    const count = await generateScheduleSlots(org.id, serviceId, from, to);
    await revalidateOrg(orgSlug);
    return { ok: true, count };
  } catch (error) {
    return toManageError("generateSlots", error);
  }
}

// ---------------------------------------------------------------------------
// Appointments
// ---------------------------------------------------------------------------
export async function setAppointmentStatus(orgSlug: string, appointmentId: string, status: string): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "MEMBER");
    const supabase = await createClient();
    const { data: appointment } = await supabase
      .from("appointments")
      .select("org_id")
      .eq("id", appointmentId)
      .maybeSingle();
    if (!appointment || (appointment as { org_id: string }).org_id !== org.id) {
      return { ok: false, error: "Appointment not found in this organization" };
    }
    await updateAppointmentStatus(appointmentId, status);
    await logAudit(org.id, "APPOINTMENT_STATUS_CHANGED", "appointment", appointmentId, { status }, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("setAppointmentStatus", error);
  }
}

// ---------------------------------------------------------------------------
// Members — assignment through the authorized lookup/backfill RPCs (0009)
// ---------------------------------------------------------------------------
const assignableRoleSchema = z.enum(["ADMIN", "MANAGER", "STAFF"]);
const addMemberSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(200),
  role: assignableRoleSchema.default("STAFF"),
  branchId: z.string().uuid().optional().or(z.literal("")).nullable(),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
});

type AssignableUserRow = {
  user_id: string;
  email: string | null;
  full_name: string | null;
  profile_exists: boolean;
  account_created_at: string | null;
};

export async function addMember(
  orgSlug: string,
  input: { email: string; role: MembershipRole; branchId?: string | null; status?: "ACTIVE" | "INACTIVE" },
): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "ADMIN");
    const values = addMemberSchema.parse({
      email: input.email,
      role: input.role,
      branchId: input.branchId ?? null,
      status: input.status ?? "ACTIVE",
    });
    const email = values.email.trim().toLowerCase();
    const supabase = await createClient();

    if (values.branchId) {
      const { data: branch } = await supabase
        .from("branches")
        .select("id")
        .eq("id", values.branchId)
        .eq("org_id", org.id)
        .maybeSingle();
      if (!branch) return { ok: false, error: "That branch does not belong to this organization" };
    }

    // Org-admin-gated lookup against auth.users (0009 RPC) — profiles RLS
    // alone cannot see a not-yet-member account, which previously made
    // every valid assignment fail with a misleading "no account" error.
    const { data: found, error: lookupError } = await supabase.rpc("find_assignable_user_by_email", {
      p_org: org.id,
      p_email: email,
    });
    if (lookupError) throw lookupError;
    const candidate = ((found ?? []) as AssignableUserRow[])[0];
    if (!candidate) {
      return {
        ok: false,
        error: "No TokenFlow account is registered with that email. Ask them to sign up first, then check the spelling.",
      };
    }

    if (!candidate.profile_exists) {
      const { error: backfillError } = await supabase.rpc("backfill_user_profile", {
        p_org: org.id,
        p_user: candidate.user_id,
      });
      if (backfillError) {
        return {
          ok: false,
          error: "That account exists but its profile is not initialized yet. Apply migration 0009_account_directory_and_staff_assignment.sql, then retry.",
        };
      }
    }

    const { data: existing } = await supabase
      .from("organization_members")
      .select("id, role, membership_status")
      .eq("org_id", org.id)
      .eq("user_id", candidate.user_id)
      .maybeSingle();
    if (existing) {
      const row = existing as { role: string; membership_status: string };
      return {
        ok: false,
        error: `That account is already a member of this organization (${row.role.toLowerCase()}, ${row.membership_status.toLowerCase()}).`,
      };
    }

    const { error } = await supabase.from("organization_members").insert({
      org_id: org.id,
      user_id: candidate.user_id,
      role: values.role as MembershipRole,
      branch_id: values.branchId || null,
      membership_status: values.status,
    });
    if (error) {
      if (error.code === "23505") return { ok: false, error: "That account is already a member of this organization" };
      throw error;
    }
    await logAudit(org.id, "MEMBER_ADDED", "member", candidate.user_id, { role: values.role, branch_id: values.branchId || null }, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("addMember", error);
  }
}

const memberRoleSchema = z.enum(["ADMIN", "MANAGER", "STAFF"]);

export async function updateMemberRole(orgSlug: string, memberId: string, role: MembershipRole): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "ADMIN");
    const nextRole = memberRoleSchema.parse(role);
    const supabase = await createClient();
    const { data: member } = await supabase
      .from("organization_members")
      .select("role")
      .eq("id", memberId)
      .eq("org_id", org.id)
      .maybeSingle();
    if (!member) return { ok: false, error: "Member not found" };
    if ((member as { role: string }).role === "OWNER") {
      return { ok: false, error: "The organization owner’s role cannot be changed here. Ownership transfers are handled by a platform administrator." };
    }
    const { error } = await supabase
      .from("organization_members")
      .update({ role: nextRole })
      .eq("id", memberId)
      .eq("org_id", org.id);
    if (error) throw error;
    await logAudit(org.id, "MEMBER_ROLE_CHANGED", "member", memberId, { role: nextRole }, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("updateMemberRole", error);
  }
}

export async function setMemberBranch(orgSlug: string, memberId: string, branchId: string | null): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "ADMIN");
    const supabase = await createClient();
    if (branchId) {
      const parsed = z.string().uuid().parse(branchId);
      const { data: branch } = await supabase
        .from("branches")
        .select("id")
        .eq("id", parsed)
        .eq("org_id", org.id)
        .maybeSingle();
      if (!branch) return { ok: false, error: "That branch does not belong to this organization" };
    }
    const { error } = await supabase
      .from("organization_members")
      .update({ branch_id: branchId })
      .eq("id", memberId)
      .eq("org_id", org.id);
    if (error) throw error;
    await logAudit(org.id, "MEMBER_BRANCH_CHANGED", "member", memberId, { branch_id: branchId }, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("setMemberBranch", error);
  }
}

export async function toggleMemberStatus(orgSlug: string, memberId: string, active: boolean): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "ADMIN");
    const supabase = await createClient();
    const { data: member } = await supabase
      .from("organization_members")
      .select("role")
      .eq("id", memberId)
      .eq("org_id", org.id)
      .maybeSingle();
    if (!member) return { ok: false, error: "Member not found" };
    if (!active && (member as { role: string }).role === "OWNER") {
      return { ok: false, error: "The organization owner cannot be deactivated" };
    }
    const { error } = await supabase
      .from("organization_members")
      .update({ membership_status: active ? "ACTIVE" : "INACTIVE" })
      .eq("id", memberId)
      .eq("org_id", org.id);
    if (error) throw error;
    await logAudit(org.id, active ? "MEMBER_ACTIVATED" : "MEMBER_DEACTIVATED", "member", memberId, { status: active ? "ACTIVE" : "INACTIVE" }, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("toggleMemberStatus", error);
  }
}

export async function removeMember(orgSlug: string, memberId: string): Promise<ManageActionResult> {
  try {
    const { org, session } = await getOrgContext(orgSlug, "ADMIN");
    const supabase = await createClient();
    const { data: member } = await supabase
      .from("organization_members")
      .select("user_id, role")
      .eq("id", memberId)
      .eq("org_id", org.id)
      .maybeSingle();
    if (!member) return { ok: false, error: "Member not found" };
    if ((member as { role: MembershipRole }).role === "OWNER") {
      return { ok: false, error: "The organization owner cannot be removed. Transfer ownership first." };
    }
    const { error } = await supabase.from("organization_members").delete().eq("id", memberId).eq("org_id", org.id);
    if (error) throw error;
    await supabase.from("staff_assignments").delete().eq("org_id", org.id).eq("user_id", (member as { user_id: string }).user_id);
    await logAudit(org.id, "MEMBER_REMOVED", "member", memberId, {}, session.userId);
    await revalidateOrg(orgSlug);
    return { ok: true };
  } catch (error) {
    return toManageError("removeMember", error);
  }
}

// ---------------------------------------------------------------------------
// Maintenance
// ---------------------------------------------------------------------------
export async function expireStaleTokens(orgSlug: string): Promise<ManageActionResult<{ count: number }>> {
  try {
    const { org } = await getOrgContext(orgSlug, "MANAGER");
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_expire_tokens", { p_org: org.id });
    if (error) throw error;
    await revalidateOrg(orgSlug);
    return { ok: true, count: Number(data ?? 0) };
  } catch (error) {
    return toManageError("expireStaleTokens", error);
  }
}
