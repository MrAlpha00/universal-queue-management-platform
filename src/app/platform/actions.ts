"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toAppError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";
import { requirePlatformAdmin } from "@/services/auth";
import { logAudit } from "@/services/audit";
import {
  findProfileByEmail,
  setUserAccessSuspension,
  updatePlatformSetting,
} from "@/services/platform";
import type { OrganizationStatus } from "@/config/constants";

const statusSchema = z.enum(["PENDING", "APPROVED", "SUSPENDED", "REJECTED"]);
const uuidSchema = z.string().uuid();
const membershipRoleSchema = z.enum(["OWNER", "ADMIN", "MANAGER", "STAFF"]);

export type PlatformActionResult = { ok: true } | { ok: false; error: string };

function toResult(error: unknown): PlatformActionResult {
  return { ok: false, error: toAppError(error).message };
}

/** Revalidates only the platform surfaces these actions can affect. */
function revalidatePlatform() {
  revalidatePath("/platform/users");
  revalidatePath("/platform/organizations");
  revalidatePath("/platform/overview");
  revalidatePath("/platform/activity");
}

export async function setOrganizationStatus(orgId: string, status: OrganizationStatus, note?: string): Promise<PlatformActionResult> {
  try {
    await requirePlatformAdmin();
    uuidSchema.parse(orgId);
    const parsed = statusSchema.parse(status);
    const cleanNote = note?.trim().slice(0, 500) || undefined;
    const supabase = await createClient();
    const { error } = await supabase.rpc("set_organization_status", {
      p_org: orgId,
      p_status: parsed,
      p_note: cleanNote ?? null,
    });
    if (error) throw new Error(error.message);
    revalidatePath("/platform/organizations");
    revalidatePath(`/platform/organizations/${orgId}`);
    revalidatePath("/platform/overview");
    return { ok: true };
  } catch (error) {
    console.error("[TokenFlow platform-action] setOrganizationStatus failed", error);
    return toResult(error);
  }
}

export async function setUserPlatformRole(userId: string, role: "USER" | "PLATFORM_ADMIN"): Promise<PlatformActionResult> {
  try {
    await requirePlatformAdmin();
    uuidSchema.parse(userId);
    const parsed = z.enum(["USER", "PLATFORM_ADMIN"]).parse(role);
    const supabase = await createClient();
    const { error } = await supabase.rpc("set_user_platform_role", {
      p_user: userId,
      p_role: parsed,
    });
    if (error) throw new Error(error.message);
    revalidatePath("/platform/users");
    revalidatePath("/platform/overview");
    return { ok: true };
  } catch (error) {
    console.error("[TokenFlow platform-action] setUserPlatformRole failed", error);
    return toResult(error);
  }
}

const BOOLEAN_SETTINGS = ["auto_approve_organizations", "allow_public_registration", "maintenance_mode"] as const;

export async function savePlatformSetting(key: string, value: unknown): Promise<PlatformActionResult> {
  try {
    await requirePlatformAdmin();
    z.string().min(1).max(100).parse(key);
    if (key === "default_booking_horizon_days") {
      const parsed = z.coerce.number().int().min(1).max(365).parse(value);
      await updatePlatformSetting(key, parsed);
    } else if ((BOOLEAN_SETTINGS as readonly string[]).includes(key)) {
      const parsed = z.boolean().parse(value);
      await updatePlatformSetting(key, parsed);
    } else {
      return { ok: false, error: `Unknown platform setting: ${key}` };
    }
    revalidatePath("/platform/settings");
    return { ok: true };
  } catch (error) {
    console.error("[TokenFlow platform-action] savePlatformSetting failed", error);
    return toResult(error);
  }
}

// ---------------------------------------------------------------------------
// Organization editing (platform administrators)
// ---------------------------------------------------------------------------
const organizationEditSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens"),
  description: z.string().trim().max(2000).optional().default(""),
  website: z.string().trim().url("Enter a valid website URL").optional().or(z.literal("")).default(""),
  logoUrl: z.string().trim().url("Enter a valid logo URL").optional().or(z.literal("")).default(""),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")).default(""),
  phone: z.string().trim().max(40).optional().default(""),
  address: z.string().trim().max(300).optional().default(""),
  timezone: z.string().trim().min(1).max(100),
  bookingHorizonDays: z.coerce.number().int().min(1).max(365),
  tokenPrefix: z.string().trim().min(1).max(6),
});

export async function updatePlatformOrganization(
  orgId: string,
  input: z.input<typeof organizationEditSchema>,
): Promise<PlatformActionResult> {
  try {
    await requirePlatformAdmin();
    uuidSchema.parse(orgId);
    const values = organizationEditSchema.parse(input);
    const supabase = await createClient();

    const { data: current, error: fetchError } = await supabase
      .from("organizations")
      .select("settings, slug")
      .eq("id", orgId)
      .maybeSingle();
    if (fetchError) throw fetchError;
    if (!current) throw new Error("Organization not found");
    const currentSettings = ((current as { settings?: Record<string, unknown> }).settings ?? {}) as Record<string, unknown>;

    const { error } = await supabase
      .from("organizations")
      .update({
        name: values.name,
        slug: slugify(values.slug),
        description: values.description || null,
        website: values.website || null,
        logo_url: values.logoUrl || null,
        email: values.email || null,
        phone: values.phone || null,
        address: values.address || null,
        timezone: values.timezone,
        settings: {
          ...currentSettings,
          booking_horizon_days: values.bookingHorizonDays,
          token_prefix: values.tokenPrefix.toUpperCase(),
        },
      })
      .eq("id", orgId);
    if (error) {
      if (error.code === "23505") return { ok: false, error: "That URL slug is already taken" };
      throw new Error(error.message);
    }
    await logAudit(orgId, "ORGANIZATION_UPDATED", "organization", orgId, {
      fields: Object.keys(values),
      platform_admin_edit: true,
    });
    revalidatePlatform();
    return { ok: true };
  } catch (error) {
    return toResult(error);
  }
}

// ---------------------------------------------------------------------------
// Ownership transfer (platform administrators, transactional RPC)
// ---------------------------------------------------------------------------
const transferSchema = z.object({
  orgId: uuidSchema,
  newOwnerEmail: z.string().trim().email(),
  previousOwnerRole: z.enum(["ADMIN", "MANAGER", "STAFF"]).default("ADMIN"),
});

export async function transferOrganizationOwnership(
  input: z.input<typeof transferSchema>,
): Promise<PlatformActionResult> {
  try {
    await requirePlatformAdmin();
    const values = transferSchema.parse(input);
    const target = await findProfileByEmail(values.newOwnerEmail);
    if (!target) {
      return {
        ok: false,
        error: "No TokenFlow account matches that email. Ask them to register first.",
      };
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_transfer_organization_ownership", {
      p_org: values.orgId,
      p_new_owner: target.id,
      p_old_owner_role: values.previousOwnerRole,
    });
    if (error) throw new Error(error.message);
    revalidatePlatform();
    return { ok: true };
  } catch (error) {
    return toResult(error);
  }
}

// ---------------------------------------------------------------------------
// Membership assignment / removal (platform administrators, RPC-backed)
// ---------------------------------------------------------------------------
const assignMemberSchema = z.object({
  orgId: uuidSchema,
  userId: uuidSchema,
  role: membershipRoleSchema,
  branchId: uuidSchema.nullable().optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
});

export async function assignOrganizationMember(
  input: z.input<typeof assignMemberSchema>,
): Promise<PlatformActionResult> {
  try {
    await requirePlatformAdmin();
    const values = assignMemberSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_assign_organization_member", {
      p_org: values.orgId,
      p_user: values.userId,
      p_role: values.role,
      p_branch: values.branchId ?? null,
      p_status: values.status,
    });
    if (error) throw new Error(error.message);
    revalidatePlatform();
    return { ok: true };
  } catch (error) {
    return toResult(error);
  }
}

const assignMemberByEmailSchema = z.object({
  orgId: uuidSchema,
  email: z.string().trim().email(),
  role: membershipRoleSchema,
  branchId: uuidSchema.nullable().optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
});

/** Assigns a membership by resolving the account email server-side. */
export async function assignOrganizationMemberByEmail(
  input: z.input<typeof assignMemberByEmailSchema>,
): Promise<PlatformActionResult> {
  try {
    await requirePlatformAdmin();
    const values = assignMemberByEmailSchema.parse(input);
    const target = await findProfileByEmail(values.email);
    if (!target) {
      return { ok: false, error: "No TokenFlow account matches that email. Ask them to register first." };
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_assign_organization_member", {
      p_org: values.orgId,
      p_user: target.id,
      p_role: values.role,
      p_branch: values.branchId ?? null,
      p_status: values.status,
    });
    if (error) throw new Error(error.message);
    revalidatePlatform();
    return { ok: true };
  } catch (error) {
    return toResult(error);
  }
}

const removeMemberSchema = z.object({ orgId: uuidSchema, userId: uuidSchema });

export async function removeOrganizationMember(
  input: z.input<typeof removeMemberSchema>,
): Promise<PlatformActionResult> {
  try {
    await requirePlatformAdmin();
    const values = removeMemberSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_remove_organization_member", {
      p_org: values.orgId,
      p_user: values.userId,
    });
    if (error) throw new Error(error.message);
    revalidatePlatform();
    return { ok: true };
  } catch (error) {
    return toResult(error);
  }
}

// ---------------------------------------------------------------------------
// User sign-in suspension / restoration (Auth Admin API, server-only)
// ---------------------------------------------------------------------------
const suspensionSchema = z.object({
  userId: uuidSchema,
  suspended: z.boolean(),
  reason: z.string().trim().max(500).optional().default(""),
});

export async function setPlatformUserSuspension(
  input: z.input<typeof suspensionSchema>,
): Promise<PlatformActionResult> {
  try {
    await requirePlatformAdmin();
    const values = suspensionSchema.parse(input);
    await setUserAccessSuspension(values.userId, values.suspended, values.reason || undefined);
    revalidatePlatform();
    return { ok: true };
  } catch (error) {
    return toResult(error);
  }
}

// ---------------------------------------------------------------------------
// Protected permanent deletion (slug-confirmed, snapshot-first RPC)
// ---------------------------------------------------------------------------
const deleteOrgSchema = z.object({
  orgId: uuidSchema,
  slugConfirm: z.string().trim().min(2).max(120),
});

export async function deletePlatformOrganization(
  input: z.input<typeof deleteOrgSchema>,
): Promise<PlatformActionResult> {
  try {
    await requirePlatformAdmin();
    const values = deleteOrgSchema.parse(input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_delete_organization", {
      p_org: values.orgId,
      p_slug_confirm: values.slugConfirm,
    });
    if (error) throw new Error(error.message);
    revalidatePlatform();
    return { ok: true };
  } catch (error) {
    return toResult(error);
  }
}
