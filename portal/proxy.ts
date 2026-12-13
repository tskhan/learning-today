import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

// Every request, prefetches included: this proxy is the one place that sets the
// Content-Security-Policy and signs out idle members, so no header may skip it.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.png|logo-dark.png).*)"],
};
