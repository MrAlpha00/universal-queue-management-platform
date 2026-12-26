import { ShieldCheck, UserRound, Users } from "lucide-react";
import { PlatformUsersTable } from "@/components/platform/users-table";
import { Pagination } from "@/components/platform/pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, SelectNative } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/misc";
import { getCurrentSession } from "@/services/auth";
import {
  getPlatformStats,
  listPlatformBranchOptions,
  listPlatformOrganizationOptions,
  listPlatformUsersPage,
} from "@/services/platform";

export const dynamic = "force-dynamic";

const SORTS = [
  { value: "created_desc", label: "Newest first" },
  { value: "created_asc", label: "Oldest first" },
  { value: "name_asc", label: "Name A–Z" },
  { value: "email_asc", label: "Email A–Z" },
] as const;

export default async function PlatformUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; role?: string; sort?: string; page?: string }>;
}) {
  const params = await searchParams;
  const page = Number.parseInt(params.page ?? "1", 10) || 1;
  const [session, stats, result, orgOptions, branchOptions] = await Promise.all([
    getCurrentSession(),
    getPlatformStats(),
    listPlatformUsersPage({ search: params.q, role: params.role, sort: params.sort, page, pageSize: 20 }),
    listPlatformOrganizationOptions(),
    listPlatformBranchOptions(),
  ]);

  const cards = [
    { label: "Total profiles", value: stats.users, icon: Users, tone: "text-violet-300" },
    { label: "Platform admins", value: stats.platformAdmins, icon: ShieldCheck, tone: "text-amber-300" },
    { label: "Showing", value: result.users.length, icon: UserRound, tone: "text-cyan-300" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Access control"
        title="Users"
        description="Every person on the platform. Manage platform administrator access, organization memberships and sign-in suspension from trusted server actions."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((item) => (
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

      <form method="get" className="grid gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 lg:grid-cols-[1fr_auto_auto_auto]">
        <Input name="q" type="search" defaultValue={params.q ?? ""} placeholder="Search by name or email…" aria-label="Search users" />
        <SelectNative name="role" defaultValue={params.role ?? ""} aria-label="Filter by platform role" className="lg:w-52">
          <option value="">all users</option>
          <option value="PLATFORM_ADMIN">platform admins</option>
          <option value="USER">standard users</option>
        </SelectNative>
        <SelectNative name="sort" defaultValue={params.sort ?? "created_desc"} aria-label="Sort users" className="lg:w-44">
          {SORTS.map((sort) => (
            <option key={sort.value} value={sort.value}>{sort.label}</option>
          ))}
        </SelectNative>
        <Button type="submit" variant="secondary">Search</Button>
      </form>

      <PlatformUsersTable
        users={result.users}
        memberships={result.memberships}
        currentUserId={session?.userId ?? ""}
        organizations={orgOptions}
        branches={branchOptions}
      />

      <Pagination
        basePath="/platform/users"
        params={{ q: params.q, role: params.role, sort: params.sort }}
        page={result.page}
        pages={result.pages}
        total={result.total}
        pageSize={result.pageSize}
      />
    </div>
  );
}
