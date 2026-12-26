import { format } from "date-fns";
import Link from "next/link";
import { BellRing, MailCheck, MailX, Timer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, SelectNative } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/misc";
import { Pagination } from "@/components/platform/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getPlatformStats, listPlatformNotificationsPage } from "@/services/platform";

export const dynamic = "force-dynamic";

const STATUSES = ["", "QUEUED", "SENT", "FAILED", "SKIPPED"] as const;

export default async function PlatformNotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  const params = await searchParams;
  const page = Number.parseInt(params.page ?? "1", 10) || 1;
  const [stats, result] = await Promise.all([
    getPlatformStats(),
    listPlatformNotificationsPage({ status: params.status, search: params.q, page, pageSize: 25 }),
  ]);
  const notifications = result.notifications;
  const queuedOnPage = notifications.filter((e) => e.status === "QUEUED").length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Deliverability"
        title="Notifications"
        description="Email delivery history across every organization on the platform."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Delivered (total)", value: stats.notificationsSent, icon: MailCheck, tone: "text-emerald-300" },
          { label: "Failed (total)", value: stats.notificationsFailed, icon: MailX, tone: "text-rose-300" },
          { label: "Queued on this page", value: queuedOnPage, icon: Timer, tone: "text-amber-300" },
          { label: "Scheduled reminders", value: stats.reminders, icon: BellRing, tone: "text-violet-300" },
        ].map((item) => (
          <Card key={item.label} className="flex items-center gap-3 p-4">
            <div className={`grid size-10 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] ${item.tone}`}>
              <item.icon className="size-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-subtle">{item.label}</p>
              <p className="text-xl font-bold tabular-nums">{item.value}</p>
            </div>
          </Card>
        ))}
      </div>

      <form method="get" className="grid gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 sm:grid-cols-[auto_1fr_auto]">
        <SelectNative name="status" defaultValue={params.status ?? ""} aria-label="Filter by delivery status" className="sm:w-44">
          {STATUSES.map((s) => (
            <option key={s || "all"} value={s}>{s ? s.toLowerCase() : "all statuses"}</option>
          ))}
        </SelectNative>
        <Input name="q" type="search" defaultValue={params.q ?? ""} placeholder="Search recipient email…" aria-label="Search recipient" />
        <Button type="submit" variant="secondary">Filter</Button>
      </form>

      <Card className="overflow-x-auto">
        {notifications.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Organization</TableHead>
                <TableHead>Event</TableHead>
                <TableHead>Recipient</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {notifications.map((event) => (
                <TableRow key={event.id}>
                  <TableCell className="text-xs font-semibold">
                    {event.organization ? (
                      <Link href={`/platform/organizations/${event.org_id ?? ""}`} className="hover:text-violet-200">
                        {event.organization.name}
                      </Link>
                    ) : (
                      "Platform"
                    )}
                  </TableCell>
                  <TableCell className="text-xs font-semibold">
                    {event.event_type.replaceAll("_", " ").toLowerCase()}
                  </TableCell>
                  <TableCell className="max-w-[220px] truncate text-xs text-muted">{event.recipient}</TableCell>
                  <TableCell className="max-w-[260px] truncate text-xs text-muted" title={event.error ?? event.subject ?? undefined}>
                    {event.subject ?? "—"}
                    {event.error && <span className="block truncate text-[11px] text-rose-300">{event.error}</span>}
                  </TableCell>
                  <TableCell>
                    <Badge
                      tone={event.status === "SENT" ? "teal" : event.status === "FAILED" ? "coral" : "amber"}
                    >
                      {event.status.toLowerCase()}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-[11px] text-subtle">
                    {format(new Date(event.created_at), "d MMM yyyy · HH:mm")}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState
            icon={BellRing}
            title="No notification history"
            description="Booking confirmations, reminders and status emails will be logged here once they are sent."
          />
        )}
      </Card>

      <Pagination
        basePath="/platform/notifications"
        params={{ status: params.status, q: params.q }}
        page={result.page}
        pages={result.pages}
        total={result.total}
        pageSize={result.pageSize}
      />
    </div>
  );
}
