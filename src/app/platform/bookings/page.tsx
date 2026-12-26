import Link from "next/link";
import { CalendarCheck2, CalendarClock, CircleSlash, CheckCircle2, Ticket } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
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
import { APPOINTMENT_STATUSES, type AppointmentStatus } from "@/config/constants";
import {
  getPlatformStats,
  listPlatformBookingsPage,
  listPlatformBranchOptions,
  listPlatformOrganizationOptions,
} from "@/services/platform";

export const dynamic = "force-dynamic";

function tokenLabel(booking: {
  tokens: Array<{ token_number: string; status: string }> | { token_number: string; status: string } | null;
}): string {
  if (!booking.tokens) return "—";
  const list = Array.isArray(booking.tokens) ? booking.tokens : [booking.tokens];
  return list[0]?.token_number ?? "—";
}

export default async function PlatformBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; org?: string; branch?: string; date?: string; page?: string }>;
}) {
  const params = await searchParams;
  const page = Number.parseInt(params.page ?? "1", 10) || 1;
  const [stats, result, orgOptions, branchOptions] = await Promise.all([
    getPlatformStats(),
    listPlatformBookingsPage({
      query: params.q,
      status: params.status,
      orgId: params.org,
      branchId: params.branch,
      date: params.date,
      page,
      pageSize: 25,
    }),
    listPlatformOrganizationOptions(),
    listPlatformBranchOptions(),
  ]);
  const bookings = result.bookings;
  const visibleBranches = params.org ? branchOptions.filter((b) => b.org_id === params.org) : branchOptions;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operations"
        title="Bookings"
        description="Every appointment across all organizations. Operational changes happen through the authorized organization workspace so token and QR state stays consistent."
      />

      <form method="get" className="grid gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 md:grid-cols-2 xl:grid-cols-[1.4fr_repeat(4,1fr)_auto]">
        <Input name="q" type="search" defaultValue={params.q ?? ""} placeholder="Search appointment ID or customer email…" aria-label="Search bookings" />
        <SelectNative name="status" defaultValue={params.status ?? ""} aria-label="Filter by status">
          <option value="">all statuses</option>
          {APPOINTMENT_STATUSES.map((value) => (
            <option key={value} value={value}>{value.replaceAll("_", " ").toLowerCase()}</option>
          ))}
        </SelectNative>
        <SelectNative name="org" defaultValue={params.org ?? ""} aria-label="Filter by organization">
          <option value="">all organizations</option>
          {orgOptions.map((org) => (
            <option key={org.id} value={org.id}>{org.name}</option>
          ))}
        </SelectNative>
        <SelectNative name="branch" defaultValue={params.branch ?? ""} aria-label="Filter by branch">
          <option value="">all branches</option>
          {visibleBranches.map((branch) => (
            <option key={branch.id} value={branch.id}>{branch.name}</option>
          ))}
        </SelectNative>
        <Input name="date" type="date" defaultValue={params.date ?? ""} aria-label="Appointment date" />
        <Button type="submit" variant="secondary">Filter</Button>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total appointments", value: stats.appointments, icon: CalendarCheck2, tone: "text-violet-300" },
          { label: "Booked now", value: stats.booked, icon: CalendarClock, tone: "text-cyan-300" },
          { label: "Completed", value: stats.completed, icon: CheckCircle2, tone: "text-emerald-300" },
          { label: "Cancelled", value: stats.cancelled, icon: CircleSlash, tone: "text-rose-300" },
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

      <Card className="overflow-x-auto">
        {bookings.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Organization</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Service · Branch</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Token</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Booked</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {bookings.map((booking) => (
                <TableRow key={booking.id}>
                  <TableCell>
                    {booking.organization ? (
                      <Link href={`/platform/organizations/${booking.org_id}`} className="text-xs font-semibold hover:text-violet-200">
                        {booking.organization.name}
                      </Link>
                    ) : (
                      <span className="text-xs">—</span>
                    )}
                    <p className="text-[11px] text-subtle">{booking.organization ? `/${booking.organization.slug}` : ""}</p>
                  </TableCell>
                  <TableCell>
                    <p className="text-xs">{booking.customer?.full_name || "—"}</p>
                    <p className="text-[11px] text-subtle">{booking.customer?.email ?? "—"}</p>
                  </TableCell>
                  <TableCell className="text-xs text-muted">
                    {booking.service?.name ?? "—"}
                    <span className="block text-[11px] text-subtle">{booking.branch?.name ?? ""}</span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted">{booking.appointment_date}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs tabular-nums text-muted">{booking.start_time.slice(0, 5)}–{booking.end_time.slice(0, 5)}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold">
                      <Ticket className="size-3.5 text-violet-300" /> {tokenLabel(booking)}
                    </span>
                  </TableCell>
                  <TableCell><StatusBadge status={booking.status as AppointmentStatus} /></TableCell>
                  <TableCell className="whitespace-nowrap text-[11px] text-subtle">
                    {new Date(booking.created_at).toLocaleDateString()}
                    <span className="block font-mono text-[10px]">{booking.id.slice(0, 8)}…</span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState
            icon={CalendarCheck2}
            title="No bookings found"
            description="Try clearing the search or filters — bookings appear here as soon as customers reserve slots."
          />
        )}
      </Card>

      <Pagination
        basePath="/platform/bookings"
        params={{ q: params.q, status: params.status, org: params.org, branch: params.branch, date: params.date }}
        page={result.page}
        pages={result.pages}
        total={result.total}
        pageSize={result.pageSize}
      />
    </div>
  );
}
