import Link from "next/link";
import {
  Activity,
  BellRing,
  Building2,
  CalendarCheck2,
  CheckCircle2,
  CircleSlash,
  MailCheck,
  MailX,
  ShieldAlert,
  Ticket,
  Users,
} from "lucide-react";
import { CountUp } from "@/components/animations/count-up";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { StatCard } from "@/components/ui/stat-card";
import { getPlatformStats, listPlatformActivity, listPlatformOrganizationsPage } from "@/services/platform";

export const dynamic = "force-dynamic";

function TrendBars({
  title,
  data,
  href,
  accentClass,
}: {
  title: string;
  data: Array<{ date: string; count: number }>;
  href: string;
  accentClass: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((sum, d) => sum + d.count, 0);
  return (
    <Card className="p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-bold">{title}</h3>
        <Link href={href} className="text-[11px] font-semibold text-violet-300 hover:text-violet-200">
          Open →
        </Link>
      </div>
      <p className="mt-1 text-[11px] text-subtle">Last 30 days · {total} total</p>
      <div className="mt-4 flex h-28 items-end gap-[3px]" role="img" aria-label={`${title}: ${total} events in the last 30 days`}>
        {data.map((d) => (
          <div
            key={d.date}
            title={`${d.date}: ${d.count}`}
            className={`min-w-0 flex-1 rounded-sm ${accentClass}`}
            style={{ height: `${Math.max(3, Math.round((d.count / max) * 100))}%` }}
          />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-subtle">
        <span>{data[0]?.date}</span>
        <span>{data[data.length - 1]?.date}</span>
      </div>
    </Card>
  );
}

function DistributionRow({ label, value, max, barClass }: { label: string; value: number; max: number; barClass: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="flex items-center gap-3 text-xs">
      <span className="w-24 shrink-0 capitalize text-muted">{label.toLowerCase().replaceAll("_", " ")}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
        <div className={`h-full rounded-full ${barClass}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-10 shrink-0 text-right font-bold tabular-nums">{value}</span>
    </div>
  );
}

export default async function PlatformOverviewPage() {
  const [stats, pendingResult, activity] = await Promise.all([
    getPlatformStats(),
    listPlatformOrganizationsPage({ status: "PENDING", page: 1, pageSize: 8 }),
    listPlatformActivity(8),
  ]);
  const pending = pendingResult.organizations;

  const cards = [
    { label: "Organizations", value: stats.organizations, icon: Building2, tone: "violet" as const, hint: `${stats.approved} approved`, href: "/platform/organizations" },
    { label: "Users", value: stats.users, icon: Users, tone: "cyan" as const, hint: `${stats.platformAdmins} platform admins`, href: "/platform/users" },
    { label: "Appointments", value: stats.appointments, icon: CalendarCheck2, tone: "teal" as const, hint: `${stats.booked} booked now`, href: "/platform/bookings" },
    { label: "Pending approvals", value: stats.pending, icon: ShieldAlert, tone: "amber" as const, hint: "Awaiting review", href: "/platform/organizations?status=PENDING" },
    { label: "Tokens issued", value: stats.tokens, icon: Ticket, tone: "violet" as const, hint: "Across all organizations", href: "/platform/bookings" },
    { label: "Completed", value: stats.completed, icon: CheckCircle2, tone: "teal" as const, hint: "Appointments finished", href: "/platform/bookings?status=COMPLETED" },
    { label: "Cancelled", value: stats.cancelled, icon: CircleSlash, tone: "coral" as const, hint: "Customer/staff cancellations", href: "/platform/bookings?status=CANCELLED" },
    { label: "Notifications sent", value: stats.notificationsSent, icon: MailCheck, tone: "cyan" as const, hint: `${stats.notificationsFailed} failed`, href: "/platform/notifications" },
  ];

  const orgMax = Math.max(1, stats.pending, stats.approved, stats.suspended, stats.rejected);
  const apptMax = Math.max(1, stats.booked, stats.completed, stats.cancelled);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Platform console"
        title="System overview"
        description="Cross-organization health, approvals and recent platform activity — every number below is live platform data."
        actions={<Button asChild variant="cyan" size="sm"><Link href="/platform/organizations"><Building2 className="size-3.5" /> Review organizations</Link></Button>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <Link key={card.label} href={card.href} className="block transition hover:-translate-y-0.5" aria-label={`${card.label}: ${card.value} — open ${card.hint}`}>
            <StatCard label={card.label} value={<CountUp value={card.value} />} icon={card.icon} tone={card.tone} hint={card.hint} />
          </Link>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <Card className="border-amber-400/20 p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold">
                <ShieldAlert className="size-4 text-amber-300" /> Awaiting approval ({stats.pending})
              </h2>
              <p className="mt-1 text-xs text-muted">New organizations need review before going public.</p>
            </div>
            <Button asChild variant="ghost" size="sm"><Link href="/platform/organizations?status=PENDING">Review all</Link></Button>
          </div>
          <div className="mt-5 space-y-2">
            {pending.length ? pending.map((org) => (
              <Link key={org.id} href={`/platform/organizations/${org.id}`} className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 transition hover:border-amber-400/25">
                <div className="grid size-9 place-items-center rounded-lg border border-amber-400/20 bg-amber-500/10 text-amber-200"><Building2 className="size-4" /></div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{org.name}</p>
                  <p className="truncate text-[11px] text-subtle">{org.owner?.email ?? org.email ?? "No contact"} · {new Date(org.created_at).toLocaleDateString()}</p>
                </div>
                <StatusBadge status={org.status} />
              </Link>
            )) : <p className="py-8 text-center text-xs text-subtle">Nothing waiting for review.</p>}
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">Organization status</h2>
              <p className="mt-1 text-xs text-muted">How every registered organization stands right now.</p>
            </div>
            <Button asChild variant="ghost" size="sm"><Link href="/platform/organizations">Directory</Link></Button>
          </div>
          <div className="mt-5 space-y-3">
            <DistributionRow label="Approved" value={stats.approved} max={orgMax} barClass="bg-emerald-400/70" />
            <DistributionRow label="Pending" value={stats.pending} max={orgMax} barClass="bg-amber-400/70" />
            <DistributionRow label="Suspended" value={stats.suspended} max={orgMax} barClass="bg-rose-400/70" />
            <DistributionRow label="Rejected" value={stats.rejected} max={orgMax} barClass="bg-slate-400/70" />
          </div>
          <h3 className="mt-6 text-sm font-bold">Appointment status</h3>
          <div className="mt-3 space-y-3">
            <DistributionRow label="Booked" value={stats.booked} max={apptMax} barClass="bg-violet-400/70" />
            <DistributionRow label="Completed" value={stats.completed} max={apptMax} barClass="bg-emerald-400/70" />
            <DistributionRow label="Cancelled" value={stats.cancelled} max={apptMax} barClass="bg-rose-400/70" />
          </div>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <TrendBars title="Organization registrations" data={stats.trends.organizations} href="/platform/organizations" accentClass="bg-violet-400/60" />
        <TrendBars title="Customer registrations" data={stats.trends.users} href="/platform/users" accentClass="bg-cyan-400/60" />
        <TrendBars title="Appointments created" data={stats.trends.appointments} href="/platform/bookings" accentClass="bg-emerald-400/60" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <Card className="p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold">Recent administrative activity</h2>
            <Button asChild variant="ghost" size="sm"><Link href="/platform/activity">View all</Link></Button>
          </div>
          <div className="mt-4 space-y-2">
            {activity.length ? activity.map((event) => (
              <div key={event.id} className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <Activity className="mt-0.5 size-4 shrink-0 text-violet-300" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold">{event.action.replaceAll("_", " ").toLowerCase()}</p>
                  <p className="truncate text-[11px] text-subtle">
                    {event.actor?.full_name || event.actor?.email || "System"} · {event.organization?.name ?? "Platform"} · {new Date(event.created_at).toLocaleString()}
                  </p>
                </div>
              </div>
            )) : <p className="py-6 text-center text-xs text-subtle">No activity yet.</p>}
          </div>
        </Card>

        <Card className="grid gap-4 p-6 sm:grid-cols-2">
          {[
            { label: "Notifications sent", value: stats.notificationsSent, icon: MailCheck, href: "/platform/notifications" },
            { label: "Notifications failed", value: stats.notificationsFailed, icon: MailX, href: "/platform/notifications?status=FAILED" },
            { label: "Scheduled reminders", value: stats.reminders, icon: BellRing, href: "/platform/notifications" },
            { label: "Total notifications", value: stats.notifications, icon: Activity, href: "/platform/notifications" },
          ].map((item) => (
            <Link key={item.label} href={item.href} className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 transition hover:border-violet-400/25">
              <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-violet-300"><item.icon className="size-5" /></div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-subtle">{item.label}</p>
                <p className="text-lg font-bold tabular-nums">{item.value}</p>
              </div>
            </Link>
          ))}
        </Card>
      </div>
    </div>
  );
}
