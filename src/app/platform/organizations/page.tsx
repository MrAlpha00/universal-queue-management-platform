import { Building2, Clock3, ShieldCheck, ShieldX } from "lucide-react";
import { PlatformOrganizationsTable } from "@/components/platform/organizations-table";
import { Pagination } from "@/components/platform/pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, SelectNative } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/misc";
import { getPlatformStats, listPlatformOrganizationsPage } from "@/services/platform";

export const dynamic = "force-dynamic";

const STATUSES = ["", "PENDING", "APPROVED", "SUSPENDED", "REJECTED"] as const;
const SORTS = [
  { value: "created_desc", label: "Newest first" },
  { value: "created_asc", label: "Oldest first" },
  { value: "name_asc", label: "Name A–Z" },
  { value: "name_desc", label: "Name Z–A" },
  { value: "status_asc", label: "Status" },
] as const;

export default async function PlatformOrganizationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; sort?: string; page?: string }>;
}) {
  const params = await searchParams;
  const page = Number.parseInt(params.page ?? "1", 10) || 1;
  const [stats, result] = await Promise.all([
    getPlatformStats(),
    listPlatformOrganizationsPage({
      search: params.q,
      status: params.status,
      sort: params.sort,
      page,
      pageSize: 20,
    }),
  ]);

  const counts = [
    { label: "Total", value: stats.organizations, icon: Building2 },
    { label: "Awaiting review", value: stats.pending, icon: Clock3 },
    { label: "Approved", value: stats.approved, icon: ShieldCheck },
    { label: "Suspended", value: stats.suspended, icon: ShieldX },
    { label: "Rejected", value: stats.rejected, icon: ShieldX },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Governance"
        title="Organizations"
        description="Review registrations, approve trusted teams and suspend accounts that break policy. Open any workspace directly from here."
      />

      <Card className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 xl:grid-cols-5">
        {counts.map((item) => (
          <div key={item.label} className="flex items-center gap-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-violet-300">
              <item.icon className="size-4" />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-subtle">{item.label}</p>
              <p className="text-lg font-bold tabular-nums">{item.value}</p>
            </div>
          </div>
        ))}
      </Card>

      <form method="get" className="grid gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 lg:grid-cols-[1fr_auto_auto_auto]">
        <Input name="q" type="search" defaultValue={params.q ?? ""} placeholder="Search by name, slug or contact email…" aria-label="Search organizations" />
        <SelectNative name="status" defaultValue={params.status ?? ""} aria-label="Filter by status" className="lg:w-44">
          {STATUSES.map((value) => (
            <option key={value || "all"} value={value}>{value ? value.toLowerCase() : "all statuses"}</option>
          ))}
        </SelectNative>
        <SelectNative name="sort" defaultValue={params.sort ?? "created_desc"} aria-label="Sort organizations" className="lg:w-44">
          {SORTS.map((sort) => (
            <option key={sort.value} value={sort.value}>{sort.label}</option>
          ))}
        </SelectNative>
        <Button type="submit" variant="secondary">Search</Button>
      </form>

      <PlatformOrganizationsTable organizations={result.organizations} />

      <Pagination
        basePath="/platform/organizations"
        params={{ q: params.q, status: params.status, sort: params.sort }}
        page={result.page}
        pages={result.pages}
        total={result.total}
        pageSize={result.pageSize}
      />
    </div>
  );
}
