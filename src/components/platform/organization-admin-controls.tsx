"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, Pause, Play, Trash2, X } from "lucide-react";
import { toast } from "sonner";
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
import { Input, Textarea } from "@/components/ui/input";
import { deletePlatformOrganization, setOrganizationStatus } from "@/app/platform/actions";
import type { OrganizationStatus } from "@/config/constants";

type OrgSummary = {
  id: string;
  name: string;
  slug: string;
  status: OrganizationStatus;
};

const STATUS_BUTTONS: Array<{ status: OrganizationStatus; label: string; icon: typeof Check }> = [
  { status: "APPROVED", label: "Approve / restore", icon: Check },
  { status: "SUSPENDED", label: "Suspend", icon: Pause },
  { status: "REJECTED", label: "Reject", icon: X },
];

export function OrganizationStatusControls({ org }: { org: OrgSummary }) {
  const router = useRouter();
  const [pending, setPending] = React.useState<OrganizationStatus | null>(null);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  // Keep the affordances unambiguous: approve whenever not approved,
  // suspend only from approved, reject whenever not rejected.
  const visible = STATUS_BUTTONS.filter((b) => {
    if (b.status === "APPROVED") return org.status !== "APPROVED";
    if (b.status === "SUSPENDED") return org.status === "APPROVED";
    return org.status !== "REJECTED";
  });

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    setError("");
    try {
      const result = await setOrganizationStatus(org.id, pending, note.trim() || undefined);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(`${org.name} updated to ${pending.toLowerCase()}`);
      setPending(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update organization");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {visible.map((b) => {
          const Icon = b.status === "APPROVED" ? Play : b.icon;
          return (
            <Button
              key={b.status}
              variant={b.status === "REJECTED" ? "destructive" : b.status === "SUSPENDED" ? "secondary" : "default"}
              size="sm"
              onClick={() => { setPending(b.status); setNote(""); setError(""); }}
            >
              <Icon className="size-3.5" /> {b.status === "APPROVED" && org.status !== "PENDING" ? "Restore / approve" : b.label}
            </Button>
          );
        })}
      </div>

      <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pending === "APPROVED" ? "Approve" : pending === "SUSPENDED" ? "Suspend" : "Reject"} {org.name}?
            </DialogTitle>
            <DialogDescription>
              This takes effect platform-wide immediately and is recorded in the audit log under your
              administrator account.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {error && <p className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-200" role="alert">{error}</p>}
            <label htmlFor="detail-status-note" className="block text-xs font-semibold text-muted">
              Administrative note (optional)
            </label>
            <Textarea
              id="detail-status-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Reason recorded with this decision"
              maxLength={500}
              className="min-h-20"
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPending(null)} disabled={busy}>Cancel</Button>
            <Button onClick={confirm} disabled={busy} loading={busy}>
              Confirm {pending?.toLowerCase()}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function OrganizationDangerZone({
  org,
  counts,
}: {
  org: OrgSummary;
  counts: { branches: number; services: number; staff: number; appointments: number };
}) {
  const router = useRouter();
  const [step, setStep] = React.useState<0 | 1 | 2>(0);
  const [slugInput, setSlugInput] = React.useState("");
  const [confirmed, setConfirmed] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  const eligible = org.status === "SUSPENDED" || org.status === "REJECTED";
  const slugMatches = slugInput.trim() === org.slug;

  async function executeDelete() {
    setBusy(true);
    setError("");
    const result = await deletePlatformOrganization({ orgId: org.id, slugConfirm: slugInput.trim() });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(`${org.name} permanently deleted`);
    router.push("/platform/organizations");
    router.refresh();
  }

  return (
    <Card className="border-rose-400/25 p-6">
      <h2 className="flex items-center gap-2 text-sm font-bold text-rose-200">
        <AlertTriangle className="size-4" /> Danger zone — permanent deletion
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        Suspension is the preferred way to stop an organization. Permanent deletion is blocked until the
        organization is <strong>suspended or rejected</strong>, requires typing its exact slug, and first
        writes a platform audit snapshot (organization details and record counts) that survives the cascade.
        Deleting removes {counts.branches} branch(es), {counts.services} service(s), {counts.staff} membership(s) and{" "}
        {counts.appointments} appointment(s)/token(s) with their history.
      </p>
      {!eligible && (
        <p className="mt-3 text-xs text-amber-200">
          Currently {org.status.toLowerCase()} — suspend or reject it above before deletion unlocks.
        </p>
      )}
      <div className="mt-4">
        <Button
          variant="destructive"
          size="sm"
          disabled={!eligible}
          onClick={() => { setStep(1); setError(""); setSlugInput(""); setConfirmed(false); }}
        >
          <Trash2 className="size-3.5" /> Delete organization…
        </Button>
      </div>

      <Dialog open={step > 0} onOpenChange={(open) => !open && setStep(0)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{step === 1 ? `Delete ${org.name}?` : "Final confirmation"}</DialogTitle>
            <DialogDescription>
              {step === 1
                ? `Permanent and irreversible. Type the exact slug ${org.slug} to continue.`
                : "This cannot be undone. The audit snapshot taken at deletion is the surviving record."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {error && <p className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-200" role="alert">{error}</p>}
            {step === 1 ? (
              <>
                <ul className="space-y-1 text-xs text-muted">
                  <li>• Organization <strong className="text-foreground">{org.name}</strong> (/{org.slug})</li>
                  <li>• {counts.branches} branches, {counts.services} services, {counts.staff} staff memberships</li>
                  <li>• {counts.appointments} appointments and their tokens / QR history</li>
                </ul>
                <div>
                  <label htmlFor="delete-slug" className="mb-1.5 block text-xs font-semibold text-muted">
                    Type <span className="font-mono text-rose-200">{org.slug}</span> to confirm
                  </label>
                  <Input
                    id="delete-slug"
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    placeholder={org.slug}
                    autoComplete="off"
                    aria-invalid={!slugMatches && slugInput.length > 0}
                  />
                </div>
              </>
            ) : (
              <label className="flex items-start gap-3 text-sm text-muted">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-0.5 size-4 accent-rose-500"
                />
                <span>
                  I understand <strong className="text-foreground">{org.name}</strong> and all of its dependent
                  records will be permanently deleted, and I have considered exporting anything needed first.
                </span>
              </label>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setStep(0)} disabled={busy}>Cancel</Button>
            {step === 1 ? (
              <Button variant="destructive" disabled={!slugMatches} onClick={() => setStep(2)}>
                Continue
              </Button>
            ) : (
              <Button variant="destructive" disabled={!confirmed || busy} loading={busy} onClick={executeDelete}>
                <Trash2 className="size-4" /> Permanently delete
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
