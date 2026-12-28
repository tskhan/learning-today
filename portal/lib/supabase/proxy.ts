import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/lib/database.types";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_URL } from "./url";
import { contentSecurityPolicy, newNonce } from "@/lib/csp";
import { signTime } from "@/lib/signed-time";
import { idleExpired, SEEN_COOKIE, timeKey } from "@/lib/session-idle";

const PUBLIC_PATHS = ["/login", "/signup", "/verify-email", "/forgot-password", "/reset-password", "/auth/confirm", "/unsubscribe", "/api/unsubscribe", "/api/cron", "/api/resend", "/api/contact"];

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Refreshes the session cookie on every request, sends signed-out visitors to /login, and sets the
 * page's Content-Security-Policy with a fresh nonce (Next.js reads it from the request to mark its
 * own scripts).
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const csp = contentSecurityPolicy(newNonce(), SUPABASE_URL);
  const next = () => {
    const headers = new Headers(request.headers);
    headers.set("Content-Security-Policy", csp);
    const res = NextResponse.next({ request: { headers } });
    res.headers.set("Content-Security-Policy", csp);
    return res;
  };
  let response = next();
  const cacheHeaders: Record<string, string> = {};

  const supabase = createServerClient<Database>(
    SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = next();
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.assign(cacheHeaders, headers ?? {});
          Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);

  if (!signedIn && !isPublic(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone();
    const next = request.nextUrl.pathname + request.nextUrl.search;
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(next)}`;
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    Object.entries(cacheHeaders).forEach(([key, value]) => redirect.headers.set(key, value));
    return redirect;
  }

  // Signed-in members are signed out after 30 minutes without a request (lib/session-idle.ts).
  // The new-password page counts too: an idle browser must not be able to change the password.
  if (signedIn && (!isPublic(request.nextUrl.pathname) || request.nextUrl.pathname === "/reset-password")) {
    const key = timeKey("seen");
    if (await idleExpired(request.cookies.get(SEEN_COOKIE)?.value, key)) {
      // Only this browser: the member may be active on another device.
      await supabase.auth.signOut({ scope: "local" });
      const url = request.nextUrl.clone();
      const next = request.nextUrl.pathname + request.nextUrl.search;
      url.pathname = "/login";
      url.search = `?timeout=1&next=${encodeURIComponent(next)}`;
      const redirect = NextResponse.redirect(url);
      response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
      redirect.cookies.delete(SEEN_COOKIE);
      Object.entries(cacheHeaders).forEach(([k, value]) => redirect.headers.set(k, value));
      return redirect;
    }
    response.cookies.set(SEEN_COOKIE, await signTime(Date.now(), key), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24,
    });
  }
  return response;
}
