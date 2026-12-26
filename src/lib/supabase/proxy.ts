import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { hasSupabaseConfig } from "@/lib/env";
import { resolvePostLoginPath } from "@/lib/redirects";
import { isAuthPage, isProtectedRoute } from "@/lib/routes";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  if (!hasSupabaseConfig()) {
    const path = request.nextUrl.pathname;
    if (isProtectedRoute(path)) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("setup", "1");
      return NextResponse.redirect(url);
    }
    return response;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;

  if (!user && isProtectedRoute(path)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  if (user && isAuthPage(path)) {
    // Already signed in: send them to their own workspace. The platform
    // role is read from the trusted profile row (RLS allows reading your
    // own profile); an explicit safe `next` continues to win, and auth
    // pages themselves resolve to the role home to avoid redirect loops.
    const { data: profile } = await supabase
      .from("profiles")
      .select("platform_role")
      .eq("id", user.id)
      .maybeSingle();
    const destination = resolvePostLoginPath(
      request.nextUrl.searchParams.get("next"),
      profile?.platform_role === "PLATFORM_ADMIN",
    );
    return NextResponse.redirect(new URL(destination, request.url));
  }

  return response;
}
