"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Ban, Loader2, ShieldCheck, ShieldOff, UserCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Textarea } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { UserMembershipDialog } from "@/components/platform/user-membership-manager";
import { setPlatformUserSuspension, setUserPlatformRole } from "@/app/platform/actions";
import type { Profile } from "@/types/domain";
import type { PlatformMembership } from "@/services/platform";

type OrgOption = { id: string; name: string; slug: string; status: string };
type BranchOption = { id: string; org_id: string; name: string; slug: string };

type ConfirmState =
  | { kind: "role"; user: Profile; role: "USER" | "PLATFORM_ADMIN" }
  | { kind: "suspend"; user: Profile }
  | { kind: "restore"; user: Profile }
  | null;

export function PlatformUsersTable({
  users,
  memberships,
  currentUserId,
  organizations,
  branches,
}: {
  users: Profile[];
  memberships: PlatformMembership[];
  currentUserId: string;
  organizations: OrgOption[];
  branches: BranchOption[];
}) {
  const router = useRouter();
  const [confirm, setConfirm] = React.useState<ConfirmState>(null);
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [manageUser, setManageUser] = React.useState<Profile | null>(null);

  const membershipsByUser = React.useMemo(() => {
    const map = new Map<string, PlatformMembership[]>();
    for (const membership of memberships) {
      const list = map.get(membership.user_id) ?? [];
      list.push(membership);
      map.set(membership.user_id, list);
    }
    return map;
  }, [memberships]);

  function ask(next: Exclude<ConfirmState, null>) {
    setError("");
    setReason("");
    setConfirm(next);
  }

  async function execute() {
    if (!confirm) return;
    setBusy(true);
    setError("");
    try {
      if (confirm.kind === "role") {
        const roleResult = await setUserPlatformRole(confirm.user.id, confirm.role);
        if (!roleResult.ok) {
          setError(roleResult.error);
          return;
        }
        toast.success(
          confirm.role === "PLATFORM_ADMIN"
            ? `${confirm.user.email ?? "User"} is now a platform administrator`
            : "Platform administrator access removed",
        );
      } else if (confirm.kind === "suspend") {
        const result = await setPlatformUserSuspension({
          userId: confirm.user.id,
          suspended: true,
          reason: reason.trim(),
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        toast.success("Sign-in access suspended", {
          description: "Existing sessions end when their token next refreshes.",
        });
      } else {
        const result = await setPlatformUserSuspension({
          userId: confirm.user.id,
          suspended: false,
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        toast.success("Sign-in access restored");
      }
      setConfirm(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update this user");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card className="overflow-x-auto">
        {users.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Person</TableHead>
                <TableHead>Organizations</TableHead>
                <TableHead>Platform role</TableHead>
                <TableHead>Access</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => {
                const orgs = membershipsByUser.get(user.id) ?? [];
                const isSelf = user.id === currentUserId;
                const suspended = Boolean(user.access_suspended_at);
                return (
                  <TableRow key={user.id}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={user.full_name} email={user.email} src={user.avatar_url} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">
                            {user.full_name || user.email || "Unnamed user"}
                            {isSelf && <span className="ml-2 text-[10px] font-bold uppercase tracking-wider text-amber-300">You</span>}
                          </p>
                          <p className="truncate text-[11px] text-subtle">{user.email ?? "—"}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {orgs.length ? (
                        <div className="flex max-w-[280px] flex-wrap gap-1">
                          {orgs.slice(0, 2).map((membership) => (
                            <Badge key={`${membership.org_id}-${membership.role}`} tone="violet">
                              {membership.organizations?.name ?? "Organization"} · {membership.role.toLowerCase()}
                            </Badge>
                          ))}
                          {orgs.length > 2 && <Badge tone="neutral">+{orgs.length - 2}</Badge>}
                        </div>
                      ) : (
                        <span className="text-xs text-subtle">No memberships</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge tone={user.platform_role === "PLATFORM_ADMIN" ? "amber" : "neutral"}>
                        {user.platform_role === "PLATFORM_ADMIN" ? (
                          <><ShieldCheck className="size-3" /> Platform admin</>
                        ) : (
                          "User"
                        )}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {suspended ? (
                        <Badge tone="coral" title={user.access_suspension_reason ?? undefined}>
                          <Ban className="size-3" /> Suspended
                        </Badge>
                      ) : (
                        <Badge tone="teal">Active</Badge>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-[11px] text-subtle">
                      {new Date(user.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => setManageUser(user)}>
                          <Users className="size-3.5 text-cyan-300" /> Memberships
                        </Button>
                        {user.platform_role === "PLATFORM_ADMIN" ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isSelf}
                            title={isSelf ? "You cannot remove your own platform access" : "Remove platform access"}
                            onClick={() => ask({ kind: "role", user, role: "USER" })}
                          >
                            <ShieldOff className="size-3.5 text-rose-300" /> Remove admin
                          </Button>
                        ) : (
                          <Button variant="ghost" size="sm" onClick={() => ask({ kind: "role", user, role: "PLATFORM_ADMIN" })}>
                            <ShieldCheck className="size-3.5 text-amber-300" /> Grant admin
                          </Button>
                        )}
                        {suspended ? (
                          <Button variant="ghost" size="sm" onClick={() => ask({ kind: "restore", user })}>
                            <UserCheck className="size-3.5 text-emerald-300" /> Restore
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isSelf}
                            title={isSelf ? "You cannot suspend your own account" : "Suspend sign-in access"}
                            onClick={() => ask({ kind: "suspend", user })}
                          >
                            <Ban className="size-3.5 text-rose-300" /> Suspend
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <EmptyState icon={Users} title="No users found" description="Try a different search term, filter or page." />
        )}
      </Card>

      <Dialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirm?.kind === "role"
                ? confirm.role === "PLATFORM_ADMIN"
                  ? `Grant platform administrator access to ${confirm.user.email ?? "this user"}?`
                  : `Remove platform administrator access from ${confirm.user.email ?? "this user"}?`
                : confirm?.kind === "suspend"
                  ? `Suspend sign-in for ${confirm.user.email ?? "this user"}?`
                  : `Restore sign-in for ${confirm?.user.email ?? "this user"}?`}
            </DialogTitle>
            <DialogDescription>
              {confirm?.kind === "role" && confirm.role === "PLATFORM_ADMIN" &&
                "This grants full platform-wide control, including every organization. The change is audited."}
              {confirm?.kind === "role" && confirm.role === "USER" &&
                "Their organization memberships are unchanged. The last platform administrator cannot be removed. The change is audited."}
              {confirm?.kind === "suspend" &&
                "They will be blocked at the next token refresh. Memberships and appointment history are preserved; nothing is deleted."}
              {confirm?.kind === "restore" && "They will be able to sign in again with their existing memberships intact."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {error && (
              <p className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-200" role="alert">{error}</p>
            )}
            {confirm?.kind === "suspend" && (
              <>
                <label htmlFor="suspension-reason" className="block text-xs font-semibold text-muted">
                  Reason (required, stored in the audit log)
                </label>
                <Textarea
                  id="suspension-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Repeated policy violations — pending review"
                  maxLength={500}
                  className="min-h-20"
                />
              </>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirm(null)} disabled={busy}>Cancel</Button>
            <Button
              variant={confirm?.kind === "role" && confirm.role === "USER" ? "destructive" : "default"}
              onClick={execute}
              disabled={busy || (confirm?.kind === "suspend" && !reason.trim())}
              loading={busy}
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {confirm?.kind === "role"
                ? confirm.role === "PLATFORM_ADMIN" ? "Grant access" : "Remove access"
                : confirm?.kind === "suspend" ? "Suspend sign-in" : "Restore sign-in"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UserMembershipDialog
        key={manageUser?.id ?? "none"}
        user={manageUser}
        memberships={memberships}
        organizations={organizations}
        branches={branches}
        onClose={() => setManageUser(null)}
      />
    </>
  );
}
