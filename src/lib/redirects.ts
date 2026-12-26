/**
 * Restricts post-auth redirects to same-origin application paths. Untrusted
 * `next` values must never be able to send a freshly authenticated user to
 * another origin.
 */
export function safeRedirectPath(value: string | null | undefined, fallback = "/dashboard"): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;

  // Reject encoded separator tricks such as /%2F%2Fevil.example and
  // /%5Cevil.example. Decode a few layers before inspecting.
  let decoded = value;
  for (let depth = 0; depth < 3; depth += 1) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch {
      return fallback;
    }
  }
  if (!decoded.startsWith("/") || decoded.startsWith("//") || decoded.includes("\\")) {
    return fallback;
  }

  try {
    const base = "https://tokenflow.invalid";
    const resolved = new URL(value, base);
    if (resolved.origin !== base) return fallback;
    if (!resolved.pathname.startsWith("/")) return fallback;
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}

/** Auth screens a signed-in user must never be bounced back to (avoids loops). */
export const AUTH_PATHS = ["/login", "/signup", "/forgot-password"] as const;

export function isAuthPath(path: string): boolean {
  return (AUTH_PATHS as readonly string[]).includes(path.split(/[?#]/)[0] ?? path);
}

/** Home workspace for a role, based on the trusted database profile role. */
export function homePathForRole(isPlatformAdmin: boolean): string {
  return isPlatformAdmin ? "/platform/overview" : "/dashboard";
}

/**
 * Resolves where a freshly authenticated user lands.
 *
 * - An explicit, safe `next` destination always wins (it was produced by the
 *   proxy for the page the user originally requested).
 * - Otherwise platform administrators go to the platform console and everyone
 *   else to the customer dashboard.
 * - A `next` pointing back at an auth page falls through to the role home so
 *   signed-in users can never loop between /login and a workspace.
 */
export function resolvePostLoginPath(
  next: string | null | undefined,
  isPlatformAdmin: boolean,
): string {
  const home = homePathForRole(isPlatformAdmin);
  if (!next) return home;
  const destination = safeRedirectPath(next, home);
  if (isAuthPath(destination)) return home;
  return destination;
}
