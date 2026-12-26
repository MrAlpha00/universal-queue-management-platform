import { format } from "date-fns";
import Link from "next/link";
import { ScrollText } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/misc";
import { Pagination } from "@/components/platform/pagination";
import { listPlatformActivityPage } from "@/services/platform";

export const dynamic = "force-dynamic";

function detailSummary(details: Record<string, unknown>): string | null {
  const parts: string[] = [];
  if (typeof details.note === "string" && details.note) parts.push(`“${details.note}”`);
  if (typeof details.reason === "string" && details.reason) parts.push(details.reason);
  if (details.from !== undefined || details.to !== undefined) {
    parts.push(`${String(details.from ?? "—")} → ${String(details.to ?? "—")}`);
  }
  if (typeof details.previous_owner_role === "string") {
    parts.push(`previous owner kept as ${details.previous_owner_role.toLowerCase()}`);
  }
  return parts.length ? parts.join(" · ") : null;
}

export default async function PlatformActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const params = await searchParams;
  const page = Number.parseInt(params.page ?? "1", 10) || 1;
  const result = await listPlatformActivityPage({ search: params.q, page, pageSize: 30 });
  const activity = result.activity;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Accountability"
        title="Platform activity"
        description="An immutable audit trail of administrative actions: approvals, ownership transfers, memberships, platform roles, suspensions and setting changes."
      />

      <form method="get" className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 sm:flex-row">
        <Input name="q" type="search" defaultValue={params.q ?? ""} placeholder="Filter by action, e.g. ownership, membership, suspended…" aria-label="Filter activity by action" className="flex-1" />
        <Button type="submit" variant="secondary">Filter</Button>
        {params.q && (
          <Button asChild variant="ghost"><Link href="/platform/activity">Clear</Link></Button>
        )}
      </form>

      <Card className="overflow-hidden">
        {activity.length ? (
          <ol className="divide-y divide-white/[0.06]">
            {activity.map((event) => {
              const summary = detailSummary((event.details ?? {}) as Record<string, unknown>);
              return (
                <li key={event.id} className="flex gap-4 p-4 transition hover:bg-white/[0.02]">
                  <Avatar name={event.actor?.full_name} email={event.actor?.email} src={event.actor?.avatar_url} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="violet">{event.action.replaceAll("_", " ").toLowerCase()}</Badge>
                      <span className="text-[11px] text-subtle">
                        {event.organization?.name ?? "Platform"} · {event.entity_type}
                        {event.entity_id ? ` · ${event.entity_id.slice(0, 8)}` : ""}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-muted">
                      {event.actor?.full_name || event.actor?.email || "System"} ·{" "}
                      {format(new Date(event.created_at), "d MMM yyyy · HH:mm")}
                    </p>
                    {summary && <p className="mt-1 text-xs text-cyan-200/90">{summary}</p>}
                    {event.details && Object.keys(event.details).length > 0 && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-[11px] font-semibold text-subtle hover:text-foreground">
                          Raw details (before / after)
                        </summary>
                        <pre className="mt-2 overflow-x-auto rounded-lg border border-white/[0.06] bg-[#050711] p-2 text-[10px] text-subtle">
                          {JSON.stringify(event.details, null, 2)}
                        </pre>
                      </details>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <EmptyState
            icon={ScrollText}
            title="No activity yet"
            description="Organization approvals, role changes and settings updates will be recorded here."
          />
        )}
      </Card>

      <Pagination
        basePath="/platform/activity"
        params={{ q: params.q }}
        page={result.page}
        pages={result.pages}
        total={result.total}
        pageSize={result.pageSize}
      />
    </div>
  );
}
