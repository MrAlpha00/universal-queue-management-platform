"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Building2,
  Check,
  Eye,
  Pause,
  Play,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/ui/badge";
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
import { setOrganizationStatus } from "@/app/platform/actions";
import type { OrganizationStatus } from "@/config/constants";
import type { PlatformOrganizationRow } from "@/services/platform";

type PendingChange = { org: PlatformOrganizationRow; status: OrganizationStatus; verb: string };

const STATUS_COPY: Record<OrganizationStatus, { verb: string; confirmLabel: string }> = {
  APPROVED: { verb: "Approve", confirmLabel: "Approve organization" },
  SUSPENDED: { verb: "Suspend", confirmLabel: "Suspend organization" },
  REJECTED: { verb: "Reject", confirmLabel: "Reject organization" },
  PENDING: { verb: "Return to pending", confirmLabel: "Return to pending" },
};

export function PlatformOrganizationsTable({
  organizations,
}: {
  organizations: PlatformOrganizationRow[];
}) {
  const router = useRouter();
  const [pendingChange, setPendingChange] = React.useState<PendingChange | null>(null);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  function ask(org: PlatformOrganizationRow, status: OrganizationStatus) {
    setError("");
    setNote("");
    setPendingChange({ org, status, verb: STATUS_COPY[status].verb });
  }

  async function confirm() {
    if (!pendingChange) return;
    setBusy(true);
    setError("");
    try {
      const result = await setOrganizationStatus(pendingChange.org.id, pendingChange.status, note.trim() || undefined);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(`${pendingChange.org.name} ${STATUS_COPY[pendingChange.status].verb.toLowerCase()}d`);
      setPendingChange(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update organization");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card className="overflow-x-auto">
        {organizations.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Organization</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead className="text-center">Branches</TableHead>
                <TableHead className="text-center">Services</TableHead>
                <TableHead className="text-center">Staff</TableHead>
                <TableHead className="text-center">Appointments</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Approved</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {organizations.map((org) => (
                <TableRow key={org.id}>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      {org.logo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={org.logo_url} alt="" className="size-9 shrink-0 rounded-lg object-cover" />
                      ) : (
                        <div className="grid size-9 shrink-0 place-items-center rounded-lg border border-violet-400/20 bg-violet-500/10 text-violet-200">
                          <Building2 className="size-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <Link
                          href={`/platform/organizations/${org.id}`}
                          className="block truncate text-sm font-semibold hover:text-violet-200"
                        >
                          {org.name}
                        </Link>
                        <p className="truncate text-[11px] text-subtle">/{org.slug}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <p className="text-xs">{org.owner?.full_name ?? "—"}</p>
                    <p className="text-[11px] text-subtle">{org.owner?.email ?? org.email ?? "—"}</p>
                  </TableCell>
                  <TableCell className="text-center text-xs tabular-nums text-muted">{org.branches_count}</TableCell>
                  <TableCell className="text-center text-xs tabular-nums text-muted">{org.services_count}</TableCell>
                  <TableCell className="text-center text-xs tabular-nums text-muted">{org.staff_count}</TableCell>
                  <TableCell className="text-center text-xs tabular-nums text-muted">{org.appointments_count}</TableCell>
                  <TableCell><StatusBadge status={org.status} /></TableCell>
                  <TableCell className="whitespace-nowrap text-[11px] text-subtle">
                    {new Date(org.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-[11px] text-subtle">
                    {org.approved_at ? new Date(org.approved_at).toLocaleDateString() : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button asChild variant="ghost" size="icon-sm" title="View details">
                        <Link href={`/platform/organizations/${org.id}`} aria-label={`View ${org.name} details`}>
                          <Eye className="size-3.5" />
                        </Link>
                      </Button>
                      <Button asChild variant="ghost" size="icon-sm" title="Open organization workspace">
                        <Link href={`/manage/${org.slug}/overview`} aria-label={`Open ${org.name} workspace`}>
                          <ArrowUpRight className="size-3.5 text-cyan-300" />
                        </Link>
                      </Button>
                      {org.status !== "APPROVED" && (
                        <Button variant="ghost" size="icon-sm" title={org.status === "PENDING" ? "Approve" : "Restore / approve"} onClick={() => ask(org, "APPROVED")}>
                          {org.status === "PENDING" ? <Check className="size-3.5 text-emerald-300" /> : <Play className="size-3.5 text-emerald-300" />}
                        </Button>
                      )}
                      {org.status === "APPROVED" && (
                        <Button variant="ghost" size="icon-sm" title="Suspend" onClick={() => ask(org, "SUSPENDED")}>
                          <Pause className="size-3.5 text-amber-300" />
                        </Button>
                      )}
                      {org.status !== "REJECTED" && (
                        <Button variant="ghost" size="icon-sm" title="Reject" onClick={() => ask(org, "REJECTED")}>
                          <X className="size-3.5 text-rose-300" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState icon={Building2} title="No organizations found" description="Try adjusting the search, filter or page." />
        )}
      </Card>

      <Dialog open={pendingChange !== null} onOpenChange={(open) => !open && setPendingChange(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pendingChange ? `${STATUS_COPY[pendingChange.status].verb} ${pendingChange.org.name}?` : ""}
            </DialogTitle>
            <DialogDescription>
              This changes the public status of <strong>/{pendingChange?.org.slug}</strong> platform-wide and
              is recorded in the audit log with your administrator account.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {error && (
              <p className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>
            )}
            <label htmlFor="org-status-note" className="block text-xs font-semibold text-muted">
              Administrative note (optional, stored with the decision)
            </label>
            <Textarea
              id="org-status-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Why is this change being made?"
              maxLength={500}
              className="min-h-20"
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPendingChange(null)} disabled={busy}>Cancel</Button>
            <Button onClick={confirm} disabled={busy} loading={busy}>
              {pendingChange ? STATUS_COPY[pendingChange.status].confirmLabel : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
