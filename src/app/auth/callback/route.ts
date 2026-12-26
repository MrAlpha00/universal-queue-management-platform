import { NextResponse } from "next/server";
import { resolvePostLoginPath } from "@/lib/redirects";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Role-aware landing page from the trusted profile row.
      let isPlatformAdmin = false;
      if (data.user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("platform_role")
          .eq("id", data.user.id)
          .maybeSingle();
        isPlatformAdmin = profile?.platform_role === "PLATFORM_ADMIN";
      }
      const destination = resolvePostLoginPath(next, isPlatformAdmin);
      return NextResponse.redirect(new URL(destination, url.origin));
    }
  }
  return NextResponse.redirect(new URL(`/login?error=auth`, url.origin));
}
