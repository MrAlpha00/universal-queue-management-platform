"use server";

import { hasSupabaseConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export type SignOutResult = { ok: true } | { ok: false; error: string };

/**
 * Signs the current user out everywhere (global scope) and clears the SSR
 * auth cookies. The result is checked explicitly: callers must not navigate
 * away while a session is still active.
 */
export async function signOutAction(): Promise<SignOutResult> {
  if (!hasSupabaseConfig()) {
    return { ok: false, error: "Supabase is not configured, so there is no session to close." };
  }
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      // Already signed out (e.g. expired session): nothing left to revoke,
      // and the proxy will treat the stale cookies as unauthenticated.
      return { ok: true };
    }
    const { error } = await supabase.auth.signOut({ scope: "global" });
    if (error) {
      // If the session vanished concurrently, treat sign-out as complete.
      const {
        data: { user: remaining },
      } = await supabase.auth.getUser();
      if (!remaining) return { ok: true };
      return { ok: false, error: error.message || "Sign-out failed. Please try again." };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Sign-out failed. Please try again.",
    };
  }
}
