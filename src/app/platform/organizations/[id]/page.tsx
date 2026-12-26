import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import {
  ArrowUpRight,
  Building2,
  CalendarCheck2,
  Clock3,
  Globe,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Users,
} from "lucide-react";
import { OrganizationDangerZone, OrganizationStatusControls } from "@/components/platform/organization-admin-controls";
import { OrganizationEditForm } from "@/components/platform/organization-edit-form";
import { OrganizationStaffManager } from "@/components/platform/organization-staff-manager";
import { OwnershipTransferForm } from "@/components/platform/ownership-transfer-form";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/misc";
import { getPlatformOrganizationById } from "@/services/platform";

export const dynamic = "force-dynamic";

function fmtDate(value: string | null | undefined) {
  return value ? format(new Date(value), "d MMM yyyy · HH:mm") : "—";
}

export default async function PlatformOrganizationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const detail = await getPlatformOrganizationById(id);
  if (!detail) notFound();

  const { org, branches, services, staff, appointmentStatusCounts, appointmentsTotal, audit, approvedBy } = detail;
  const ownerEmail = org.owner?.email ?? org.email;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Organization governance"
        title={org.name}
        description={`/${org.slug} · created ${fmtDate(org.created_at)}`}
        actions={
          <>
            <StatusBadge status={org.status} />
            <Button asChild variant="cyan" size="sm">
              <Link href={`/manage/${org.slug}/overview`}>
                <ArrowUpRight className="size-3.5" /> Open organization workspace
              </Link>
            </Button>
          </>
        }
      />

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <OrganizationStatusControls org={{ id: org.id, name: org.name, slug: org.slug, status: org.status }} />
          <p className="text-xs text-subtle">
            {org.approved_at
              ? `Approved ${fmtDate(org.approved_at)}${approvedBy ? ` by ${approvedBy.full_name || approvedBy.email}` : ""}`
              : "Not yet approved"}
          </p>
        </div>
        {org.approval_note && (
          <p className="mt-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-xs text-muted">
            Latest administrative note: {org.approval_note}
          </p>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-6">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Building2 className="size-4 text-violet-300" /> Organization details
          </h2>
          <div className="mt-4">
            <OrganizationEditForm org={org} />
          </div>
        </Card>

        <div className="space-y-5">
          <Card className="p-6">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <ShieldCheck className="size-4 text-emerald-300" /> Owner
            </h2>
            <p className="mt-3 text-sm font-semibold">{org.owner?.full_name ?? "—"}</p>
            <p className="text-xs text-subtle">{ownerEmail ?? "No email on file"}</p>
            <dl className="mt-4 space-y-2 text-xs text-muted">
              <div className="flex gap-2"><Mail className="mt-0.5 size-3.5 shrink-0" /> {org.email ?? "—"}</div>
              <div className="flex gap-2"><Phone className="mt-0.5 size-3.5 shrink-0" /> {org.phone ?? "—"}</div>
              <div className="flex gap-2"><MapPin className="mt-0.5 size-3.5 shrink-0" /> {org.address ?? "—"}</div>
              <div className="flex gap-2"><Globe className="mt-0.5 size-3.5 shrink-0" />
                {org.website ? <a className="text-cyan-300 hover:underline" href={org.website} target="_blank" rel="noreferrer">{org.website}</a> : "—"}
              </div>
              <div className="flex gap-2"><Clock3 className="mt-0.5 size-3.5 shrink-0" /> {org.timezone}</div>
            </dl>
          </Card>

          <Card className="p-6">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <CalendarCheck2 className="size-4 text-cyan-300" /> Appointments ({appointmentsTotal})
            </h2>
            <div className="mt-3 space-y-2">
              {Object.entries(appointmentStatusCounts).length ? (
                Object.entries(appointmentStatusCounts).map(([status, count]) => (
                  <div key={status} className="flex items-center justify-between text-xs">
                    <span className="text-muted">{status.replaceAll("_", " ").toLowerCase()}</span>
                    <span className="font-bold tabular-nums">{count}</span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-subtle">No appointments yet.</p>
              )}
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="text-sm font-bold">Branches ({branches.length})</h2>
          {branches.length ? (
            <ul className="mt-3 space-y-2">
              {branches.map((b) => (
                <li key={b.id} className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-xs">
                  <p className="text-sm font-semibold">{b.name} {!b.is_active && <span className="text-rose-300">(inactive)</span>}</p>
                  <p className="mt-0.5 text-subtle">/{b.slug}{b.city ? ` · ${b.city}` : ""}{b.phone ? ` · ${b.phone}` : ""}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={Building2} title="No branches" description="This organization has no branch records." className="mt-3 py-8" />
          )}
        </Card>

        <Card className="p-6">
          <h2 className="text-sm font-bold">Services ({services.length})</h2>
          {services.length ? (
            <ul className="mt-3 space-y-2">
              {services.map((s) => (
                <li key={s.id} className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-xs">
                  <p className="text-sm font-semibold">{s.name} {!s.is_active && <span className="text-rose-300">(inactive)</span>}</p>
                  <p className="mt-0.5 text-subtle">/{s.slug} · {s.duration_minutes} min · capacity {s.capacity}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={CalendarCheck2} title="No services" description="No services have been created yet." className="mt-3 py-8" />
          )}
        </Card>
      </div>

      <Card className="p-6">
        <h2 className="flex items-center gap-2 text-base font-bold">
          <Users className="size-4 text-cyan-300" /> Staff & memberships ({staff.length})
        </h2>
        <p className="mt-1 text-xs text-muted">
          Roles: owner (single, transfer-only) · admin (settings & staff) · manager (services, schedules, appointments) · staff (queue & scanner).
        </p>
        <div className="mt-4">
          <OrganizationStaffManager orgId={org.id} staff={staff} branches={branches} />
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="text-base font-bold">Transfer ownership</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Moves the organization to another registered TokenFlow account transactionally. The current owner
          ({ownerEmail ?? "unassigned"}) keeps the role selected below; exactly one OWNER remains afterwards.
        </p>
        <div className="mt-4">
          <OwnershipTransferForm orgId={org.id} currentOwnerEmail={ownerEmail} />
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="text-base font-bold">Approval & audit history</h2>
        {audit.length ? (
          <ol className="mt-4 space-y-2">
            {audit.map((event) => (
              <li key={event.id} className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{event.action.replaceAll("_", " ").toLowerCase()}</span>
                  <span className="text-subtle">{fmtDate(event.created_at)}</span>
                </div>
                <p className="mt-1 text-muted">
                  By {event.actor?.full_name || event.actor?.email || "System"} · {event.entity_type}
                </p>
                {event.details && Object.keys(event.details).length > 0 && (
                  <p className="mt-1 break-words text-subtle">{JSON.stringify(event.details)}</p>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 text-xs text-subtle">No audit events recorded for this organization yet.</p>
        )}
      </Card>

      <OrganizationDangerZone
        org={{ id: org.id, name: org.name, slug: org.slug, status: org.status }}
        counts={{
          branches: branches.length,
          services: services.length,
          staff: staff.length,
          appointments: appointmentsTotal,
        }}
      />
    </div>
  );
}
