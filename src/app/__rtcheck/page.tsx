import { DashboardShell } from "@/components/layout/dashboard-shell";
import { customerNav, managementNav, platformNav } from "@/config/navigation";

export const dynamic = "force-dynamic";

// TEMPORARY runtime verification route — mirrors the three server layouts
// passing nav config into the client DashboardShell. Delete before commit.
export default function RtCheckPage() {
  const user = { name: "RT Check", email: "rt@example.com", avatarUrl: null };
  return (
    <div>
      <DashboardShell nav={customerNav} user={user} workspaceLabel="Customer workspace">
        <p>customer-shell-ok</p>
      </DashboardShell>
      <DashboardShell
        nav={managementNav("acme")}
        user={user}
        workspaceLabel="Acme · Management"
        workspaceHref="/manage/acme/overview"
        accent="cyan"
      >
        <p>management-shell-ok</p>
      </DashboardShell>
      <DashboardShell
        nav={platformNav}
        user={user}
        workspaceLabel="Platform console"
        workspaceHref="/platform/overview"
        accent="amber"
      >
        <p>platform-shell-ok</p>
      </DashboardShell>
    </div>
  );
}
