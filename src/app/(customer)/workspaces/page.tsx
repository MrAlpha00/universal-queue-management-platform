import Link from "next/link";
import { ArrowRight, Building2, LayoutDashboard, Plus, ShieldCheck } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/misc";
import { getCurrentSession, listUserOrganizations } from "@/services/auth";

export const dynamic = "force-dynamic";

export default async function WorkspacesPage() {
  const [session, memberships] = await Promise.all([
    getCurrentSession(),
    listUserOrganizations(),
  ]);
  const isPlatformAdmin = session?.profile.platform_role === "PLATFORM_ADMIN";

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Account"
        title="My workspaces"
        description="Every workspace this account can open. Use the switcher in the sidebar at any time to jump between them."
        actions={
          <Button asChild size="sm"><Link href="/onboarding/organization"><Plus className="size-3.5" /> Create organization</Link></Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Link
          href="/dashboard"
          className="group flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 transition hover:border-violet-400/30 hover:bg-white/[0.045]"
        >
          <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-violet-400/25 bg-violet-500/12 text-violet-200">
            <LayoutDashboard className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">Customer workspace</p>
            <p className="mt-0.5 text-xs text-muted">Discover organizations, book and manage your appointments.</p>
          </div>
          <ArrowRight className="size-4 shrink-0 text-subtle transition group-hover:text-foreground" />
        </Link>

        {isPlatformAdmin && (
          <Link
            href="/platform/overview"
            className="group flex items-center gap-4 rounded-2xl border border-amber-400/25 bg-amber-500/[0.06] p-5 transition hover:border-amber-400/40 hover:bg-amber-500/[0.09]"
          >
            <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-amber-400/25 bg-amber-500/12 text-amber-200">
              <ShieldCheck className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">Platform administration</p>
              <p className="mt-0.5 text-xs text-muted">Govern every organization and user on TokenFlow.</p>
            </div>
            <ArrowRight className="size-4 shrink-0 text-subtle transition group-hover:text-foreground" />
          </Link>
        )}
      </div>

      <Card className="p-6">
        <div className="flex items-center gap-2 text-sm font-bold">
          <Building2 className="size-4 text-cyan-300" /> Organizations you belong to
          <span className="text-xs font-normal text-subtle">({memberships.length})</span>
        </div>
        {memberships.length ? (
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {memberships.map((membership) => {
              const org = membership.organizations;
              if (!org) return null;
              return (
                <Link
                  key={org.id}
                  href={`/manage/${org.slug}/overview`}
                  className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5 transition hover:border-cyan-400/25 hover:bg-white/[0.04]"
                >
                  <div className="grid size-9 shrink-0 place-items-center rounded-lg border border-cyan-400/20 bg-cyan-500/10 font-mono text-[10px] font-bold text-cyan-200">
                    {org.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-foreground">{org.name}</p>
                    <p className="mt-0.5 text-[10px] text-subtle">
                      {membership.role.replaceAll("_", " ").toLowerCase()} · /{org.slug}
                    </p>
                  </div>
                  <StatusBadge status={org.status} showDot={false} />
                  <ArrowRight className="size-3.5 shrink-0 text-subtle" />
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="mt-2">
            <EmptyState
              icon={Building2}
              title="No organization workspace yet"
              description="Create your first organization to start offering services, or ask an organization owner to invite this account."
              action={<Button asChild size="sm"><Link href="/onboarding/organization">Create organization</Link></Button>}
            />
          </div>
        )}
      </Card>

      {isPlatformAdmin && (
        <p className="text-xs leading-relaxed text-subtle">
          As a platform administrator you can also open any organization from the{" "}
          <Link href="/platform/organizations" className="font-semibold text-amber-300 hover:text-amber-200">
            platform organization directory
          </Link>
          .
        </p>
      )}
    </div>
  );
}
