import { NextResponse } from "next/server";
import { hasSupabaseConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/**
 * No-JS / external fallback for sign-out (POST only). The in-app UI uses the
 * `signOutAction` Server Action; this handler keeps direct links working and
 * now checks the Supabase result instead of blindly redirecting.
 */
export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  if (!hasSupabaseConfig()) {
    return NextResponse.redirect(new URL("/login?setup=1", origin), { status: 303 });
  }
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.redirect(new URL("/login?signedOut=1", origin), { status: 303 });
    }
    const { error } = await supabase.auth.signOut({ scope: "global" });
    if (error) {
      return NextResponse.redirect(new URL("/login?error=logout_failed", origin), {
        status: 303,
      });
    }
  } catch {
    return NextResponse.redirect(new URL("/login?error=logout_failed", origin), { status: 303 });
  }
  return NextResponse.redirect(new URL("/login?signedOut=1", origin), { status: 303 });
}
