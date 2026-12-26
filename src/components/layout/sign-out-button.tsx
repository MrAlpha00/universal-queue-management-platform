"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogOut } from "lucide-react";
import { toast } from "sonner";
import { signOutAction } from "@/app/auth/actions";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/env";
import { cn } from "@/lib/utils";

/**
 * Reliable sign-out control shared by every workspace shell.
 *
 * Deliberately invokes the Server Action from an event handler instead of a
 * native `<form action="/auth/sign-out">` nested inside a Radix dropdown
 * item: Radix closes/unmounts the menu on select, which could cancel the
 * native submission before the route handler ran. The Server Action result
 * is checked — navigation to /login only happens after Supabase confirms
 * the session is gone, and failures surface as a toast instead of leaving
 * the user half-signed-out.
 */
export function SignOutButton({
  className,
  label = "Log out",
  showIcon = true,
}: {
  className?: string;
  label?: string;
  showIcon?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);

  async function handleSignOut() {
    if (pending) return;
    setPending(true);
    const result = await signOutAction();
    if (!result.ok) {
      toast.error("Could not sign you out", { description: result.error });
      setPending(false);
      return;
    }
    // Best effort: clear any browser-side Supabase session state too.
    if (hasSupabaseConfig()) {
      try {
        await createClient().auth.signOut({ scope: "local" });
      } catch {
        // Server cookies are already cleared; nothing else to do.
      }
    }
    router.replace("/login?signedOut=1");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={pending}
      aria-busy={pending}
      className={cn("inline-flex items-center gap-2", className)}
    >
      {pending ? (
        <Loader2 className="size-4 animate-spin" aria-hidden />
      ) : showIcon ? (
        <LogOut className="size-4" aria-hidden />
      ) : null}
      {pending ? "Signing out…" : label}
    </button>
  );
}
