import type { SupabaseClient } from "@supabase/supabase-js";

/** Wrong join codes allowed from one network address before sign-up pauses for that address. */
export const JOIN_CODE_LIMIT = { attempts: 10, minutes: 15 } as const;

/**
 * "Send a new code" requests are counted in the same table with the same limit, under this key,
 * so they and wrong join codes never use up each other's attempts.
 */
export const codeRequestKey = (ip: string): string => `code:${ip}`;
/** Password-reset requests, counted the same way under their own key. */
export const resetRequestKey = (ip: string): string => `reset:${ip}`;
/** Wrong confirmation codes typed on the verify page, counted the same way under their own key. */
export const verifyCodeKey = (ip: string): string => `verify:${ip}`;

/**
 * The visitor's network address. On Vercel, x-vercel-forwarded-for and x-forwarded-for are set by
 * the platform (any value the visitor sends is replaced), and the first entry is the visitor.
 * Locally there is none. Clamped to 64 characters, so an odd header can't bloat the table.
 */
export function ipFromHeaders(h: Pick<Headers, "get">): string {
  const first = (name: string) => h.get(name)?.split(",")[0]?.trim();
  const ip = first("x-vercel-forwarded-for") || first("x-forwarded-for") || h.get("x-real-ip")?.trim() || "unknown";
  return ip.slice(0, 64);
}

/**
 * True when this address has used up its wrong join codes for now. If the check itself fails
 * (for example the table is missing), sign-up is allowed and the problem is logged, so a
 * database hiccup never locks the whole batch out.
 */
export async function tooManyWrongCodes(admin: SupabaseClient, ip: string, now: Date = new Date()): Promise<boolean> {
  const since = new Date(now.getTime() - JOIN_CODE_LIMIT.minutes * 60_000).toISOString();
  const { count, error } = await admin
    .from("signup_attempts")
    .select("id", { count: "exact", head: true })
    .eq("ip", ip)
    .gt("attempted_at", since);
  if (error) {
    console.error("signUp: could not check wrong join code attempts", error);
    return false;
  }
  return (count ?? 0) >= JOIN_CODE_LIMIT.attempts;
}

/** Records one wrong join code, and clears records older than a day. */
export async function recordWrongCode(admin: SupabaseClient, ip: string, now: Date = new Date()): Promise<void> {
  const { error } = await admin.from("signup_attempts").insert({ ip });
  if (error) console.error("signUp: could not record a wrong join code", error);
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60_000).toISOString();
  await admin.from("signup_attempts").delete().lt("attempted_at", dayAgo);
}
