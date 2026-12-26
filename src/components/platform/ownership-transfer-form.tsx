"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, SelectNative } from "@/components/ui/input";
import { transferOrganizationOwnership } from "@/app/platform/actions";

export function OwnershipTransferForm({
  orgId,
  currentOwnerEmail,
}: {
  orgId: string;
  currentOwnerEmail?: string | null;
}) {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [previousRole, setPreviousRole] = React.useState<"ADMIN" | "MANAGER" | "STAFF">("ADMIN");
  const [confirming, setConfirming] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  async function execute() {
    setBusy(true);
    setError("");
    const result = await transferOrganizationOwnership({
      orgId,
      newOwnerEmail: email.trim(),
      previousOwnerRole: previousRole,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      setConfirming(false);
      return;
    }
    toast.success("Ownership transferred", {
      description: `${currentOwnerEmail ?? "The previous owner"} keeps access as ${previousRole.toLowerCase()}.`,
    });
    setEmail("");
    setConfirming(false);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {error && (
        <p className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-200" role="alert">{error}</p>
      )}
      {!confirming ? (
        <>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="New owner’s TokenFlow email"
              aria-label="New owner email"
            />
            <SelectNative
              value={previousRole}
              onChange={(e) => setPreviousRole(e.target.value as "ADMIN" | "MANAGER" | "STAFF")}
              aria-label="Role kept by the previous owner"
              className="sm:w-64"
            >
              <option value="ADMIN">Previous owner becomes admin</option>
              <option value="MANAGER">Previous owner becomes manager</option>
              <option value="STAFF">Previous owner becomes staff</option>
            </SelectNative>
          </div>
          <Button disabled={!email.trim()} onClick={() => { setError(""); setConfirming(true); }}>
            <ArrowRightLeft className="size-4" /> Review transfer…
          </Button>
        </>
      ) : (
        <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.07] p-4 text-sm leading-relaxed text-amber-100">
          <p>
            Transfer ownership to <strong>{email.trim()}</strong>? The new owner becomes the single OWNER and{" "}
            <strong>{currentOwnerEmail ?? "the previous owner"}</strong> keeps access as{" "}
            <strong>{previousRole.toLowerCase()}</strong>. This is recorded in the audit log.
          </p>
          <div className="mt-3 flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={busy}>Back</Button>
            <Button size="sm" onClick={execute} disabled={busy} loading={busy}>
              <ArrowRightLeft className="size-3.5" /> Transfer ownership
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
