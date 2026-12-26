"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SelectNative } from "@/components/ui/input";
import { assignOrganizationMember, removeOrganizationMember } from "@/app/platform/actions";
import type { MembershipRole } from "@/config/constants";
import type { Profile } from "@/types/domain";
import type { PlatformMembership } from "@/services/platform";

export const ROLE_EXPLANATIONS: Record<MembershipRole, string> = {
  OWNER: "Full control, including organization settings and ownership. Exactly one per organization — use ownership transfer to change it.",
  ADMIN: "Manages organization settings and staff memberships.",
  MANAGER: "Manages services, schedules, branches and appointments.",
  STAFF: "Operates the queue and QR scanner; updates appointment status only.",
};

type OrgOption = { id: string; name: string; slug: string; status: string };
type BranchOption = { id: string; org_id: string; name: string; slug: string };

export function UserMembershipDialog({
  user,
  memberships,
  organizations,
  branches,
  onClose,
}: {
  user: Profile | null;
  memberships: PlatformMembership[];
  organizations: OrgOption[];
  branches: BranchOption[];
  onClose: () => void;
}) {
  const router = useRouter();
  // Callers remount this dialog per user (key=user.id), so initial state
  // always reflects the newly opened account without an effect reset.
  const [orgId, setOrgId] = React.useState(() => organizations[0]?.id ?? "");
  const [role, setRole] = React.useState<MembershipRole>("STAFF");
  const [branchId, setBranchId] = React.useState("");
  const [status, setStatus] = React.useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");

  const orgBranches = branches.filter((b) => b.org_id === orgId);
  const userMemberships = user ? memberships.filter((m) => m.user_id === user.id) : [];

  async function run(key: string, action: () => Promise<{ ok: boolean; error?: string }>, success: string) {
    setBusy(key);
    setError("");
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.error ?? "Action failed");
        return;
      }
      toast.success(success);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  if (!user) return null;

  return (
    <Dialog open={user !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="wide">
        <DialogHeader>
          <DialogTitle>Memberships for {user.full_name || user.email}</DialogTitle>
          <DialogDescription>
            Assign this account to organizations and manage its roles. Platform administrator access is a
            separate control on the users list — it never changes automatically here.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-6">
          {error && (
            <p className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>
          )}

          <section aria-label="Current memberships">
            <h3 className="flex items-center gap-2 text-sm font-bold"><Users className="size-4 text-cyan-300" /> Current memberships</h3>
            {userMemberships.length ? (
              <ul className="mt-3 space-y-2">
                {userMemberships.map((m) => (
                  <li key={m.org_id} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{m.organizations?.name ?? "Organization"}</p>
                      <p className="text-[11px] text-subtle">/{m.organizations?.slug} · {m.membership_status?.toLowerCase()}</p>
                    </div>
                    <Badge tone={m.role === "OWNER" ? "amber" : "violet"}>{m.role.toLowerCase()}</Badge>
                    <SelectNative
                      aria-label={`Role in ${m.organizations?.name ?? "organization"}`}
                      defaultValue={m.role}
                      className="h-9 w-36"
                      onChange={(e) => {
                        const nextRole = e.target.value as MembershipRole;
                        void run(
                          `role-${m.org_id}`,
                          () => assignOrganizationMember({
                            orgId: m.org_id,
                            userId: user.id,
                            role: nextRole,
                            branchId: m.branch_id ?? null,
                            status: (m.membership_status as "ACTIVE" | "INACTIVE") ?? "ACTIVE",
                          }),
                          "Membership role updated",
                        );
                      }}
                    >
                      {(Object.keys(ROLE_EXPLANATIONS) as MembershipRole[]).map((r) => (
                        <option key={r} value={r}>{r.toLowerCase()}</option>
                      ))}
                    </SelectNative>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title={m.role === "OWNER" ? "Transfer ownership before removing the owner" : "Remove membership"}
                      disabled={busy !== null || m.role === "OWNER"}
                      onClick={() =>
                        void run(
                          `remove-${m.org_id}`,
                          () => removeOrganizationMember({ orgId: m.org_id, userId: user.id }),
                          "Membership removed",
                        )
                      }
                    >
                      {busy === `remove-${m.org_id}` ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5 text-rose-300" />}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-subtle">This account belongs to no organization yet.</p>
            )}
          </section>

          <section aria-label="Assign to an organization" className="border-t border-white/[0.08] pt-5">
            <h3 className="flex items-center gap-2 text-sm font-bold"><UserPlus className="size-4 text-violet-300" /> Assign to an organization</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-muted">Organization</span>
                <SelectNative value={orgId} onChange={(e) => { setOrgId(e.target.value); setBranchId(""); }} aria-label="Organization">
                  {organizations.map((org) => (
                    <option key={org.id} value={org.id}>{org.name} ({org.status.toLowerCase()})</option>
                  ))}
                </SelectNative>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-muted">Branch (optional)</span>
                <SelectNative value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Branch">
                  <option value="">Any branch</option>
                  {orgBranches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </SelectNative>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-muted">Role</span>
                <SelectNative value={role} onChange={(e) => setRole(e.target.value as MembershipRole)} aria-label="Membership role">
                  {(Object.keys(ROLE_EXPLANATIONS) as MembershipRole[]).map((r) => (
                    <option key={r} value={r}>{r.toLowerCase()}</option>
                  ))}
                </SelectNative>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-muted">Membership status</span>
                <SelectNative value={status} onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")} aria-label="Membership status">
                  <option value="ACTIVE">active</option>
                  <option value="INACTIVE">inactive</option>
                </SelectNative>
              </label>
            </div>
            <p className="mt-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-xs leading-relaxed text-muted" aria-live="polite">
              <strong className="text-foreground">{role}:</strong> {ROLE_EXPLANATIONS[role]}
            </p>
            <div className="mt-4 flex justify-end">
              <Button
                disabled={busy !== null || !orgId}
                loading={busy === "assign"}
                onClick={() =>
                  void run(
                    "assign",
                    () => assignOrganizationMember({
                      orgId,
                      userId: user.id,
                      role,
                      branchId: branchId || null,
                      status,
                    }),
                    "Membership assigned",
                  )
                }
              >
                <UserPlus className="size-4" /> Assign membership
              </Button>
            </div>
          </section>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
