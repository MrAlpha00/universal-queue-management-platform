"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Ban, Loader2, Trash2, UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, SelectNative } from "@/components/ui/input";
import { ROLE_EXPLANATIONS } from "@/components/platform/user-membership-manager";
import {
  assignOrganizationMember,
  assignOrganizationMemberByEmail,
  removeOrganizationMember,
} from "@/app/platform/actions";
import type { MembershipRole } from "@/config/constants";
import type { Branch, Profile } from "@/types/domain";

export type StaffRow = {
  id: string;
  user_id: string;
  role: string;
  branch_id: string | null;
  membership_status: string;
  created_at: string;
  profile: Profile | null;
};

export function OrganizationStaffManager({
  orgId,
  staff,
  branches,
}: {
  orgId: string;
  staff: StaffRow[];
  branches: Branch[];
}) {
  const router = useRouter();
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<MembershipRole>("STAFF");
  const [branchId, setBranchId] = React.useState("");
  const [status, setStatus] = React.useState<"ACTIVE" | "INACTIVE">("ACTIVE");

  async function run(key: string, action: () => Promise<{ ok: boolean; error?: string }>, okMessage: string) {
    setBusyKey(key);
    setError("");
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.error ?? "Action failed");
        return;
      }
      toast.success(okMessage);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-5">
      {error && (
        <p className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-200" role="alert">{error}</p>
      )}

      {staff.length ? (
        <ul className="space-y-2">
          {staff.map((member) => {
            const branch = branches.find((b) => b.id === member.branch_id);
            const isOwner = member.role === "OWNER";
            return (
              <li key={member.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                <Avatar name={member.profile?.full_name} email={member.profile?.email} src={member.profile?.avatar_url} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {member.profile?.full_name || member.profile?.email || "Unknown user"}
                    {isOwner && <span className="ml-2 text-[10px] font-bold uppercase tracking-wider text-amber-300">Owner</span>}
                  </p>
                  <p className="truncate text-[11px] text-subtle">
                    {member.profile?.email ?? "—"} · {branch ? branch.name : "any branch"} · {member.membership_status.toLowerCase()}
                  </p>
                </div>
                <Badge tone={member.membership_status === "ACTIVE" ? "teal" : "neutral"}>{member.membership_status.toLowerCase()}</Badge>
                <SelectNative
                  aria-label={`Role for ${member.profile?.email ?? "member"}`}
                  defaultValue={member.role}
                  className="h-9 w-36"
                  disabled={busyKey !== null}
                  onChange={(e) =>
                    void run(member.id, () =>
                      assignOrganizationMember({
                        orgId,
                        userId: member.user_id,
                        role: e.target.value as MembershipRole,
                        branchId: member.branch_id,
                        status: member.membership_status as "ACTIVE" | "INACTIVE",
                      }), "Role updated")
                  }
                >
                  {(Object.keys(ROLE_EXPLANATIONS) as MembershipRole[]).map((r) => (
                    <option key={r} value={r}>{r.toLowerCase()}</option>
                  ))}
                </SelectNative>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busyKey !== null}
                  onClick={() =>
                    void run(`${member.id}-status`, () =>
                      assignOrganizationMember({
                        orgId,
                        userId: member.user_id,
                        role: member.role as MembershipRole,
                        branchId: member.branch_id,
                        status: member.membership_status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                      }), member.membership_status === "ACTIVE" ? "Membership deactivated" : "Membership activated")
                  }
                >
                  {busyKey === `${member.id}-status` ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : member.membership_status === "ACTIVE" ? (
                    <><Ban className="size-3.5 text-amber-300" /> Deactivate</>
                  ) : (
                    <><UserCheck className="size-3.5 text-emerald-300" /> Activate</>
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title={isOwner ? "Transfer ownership before removing the owner" : "Remove member"}
                  disabled={busyKey !== null || isOwner}
                  onClick={() =>
                    void run(`${member.id}-remove`, () =>
                      // Owner removal is refused by the RPC; the button is
                      // disabled for owners so this only fires for members.
                      removeOrganizationMember({ orgId, userId: member.user_id }), "Member removed")
                  }
                >
                  {busyKey === `${member.id}-remove` ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="size-3.5 text-rose-300" />
                  )}
                </Button>
                {isOwner && <span className="sr-only">Owner cannot be removed; transfer ownership first.</span>}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs text-subtle">No memberships recorded for this organization.</p>
      )}

      <form
        className="border-t border-white/[0.08] pt-5"
        onSubmit={(e) => {
          e.preventDefault();
          void run("assign", () =>
            assignOrganizationMemberByEmail({
              orgId,
              email: email.trim(),
              role,
              branchId: branchId || null,
              status,
            }), "Member assigned").then(() => setEmail(""));
        }}
      >
        <h3 className="flex items-center gap-2 text-sm font-bold"><UserPlus className="size-4 text-violet-300" /> Assign an existing TokenFlow user</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
          <Input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            aria-label="User email"
          />
          <SelectNative value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Branch" className="sm:w-44">
            <option value="">any branch</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </SelectNative>
          <SelectNative value={role} onChange={(e) => setRole(e.target.value as MembershipRole)} aria-label="Role" className="sm:w-36">
            {(Object.keys(ROLE_EXPLANATIONS) as MembershipRole[]).filter((r) => r !== "OWNER").map((r) => (
              <option key={r} value={r}>{r.toLowerCase()}</option>
            ))}
          </SelectNative>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted" aria-live="polite">
          <strong className="text-foreground">{role}:</strong> {ROLE_EXPLANATIONS[role]} OWNER is only granted through the ownership transfer below.
        </p>
        <div className="mt-3 flex items-center gap-3">
          <SelectNative value={status} onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")} aria-label="Membership status" className="w-40">
            <option value="ACTIVE">active</option>
            <option value="INACTIVE">inactive</option>
          </SelectNative>
          <Button type="submit" disabled={busyKey !== null || !email.trim()} loading={busyKey === "assign"}>
            <UserPlus className="size-4" /> Assign member
          </Button>
        </div>
      </form>
    </div>
  );
}
