import { readSignedTime } from "@/lib/signed-time";

/** A signed-in member is signed out after this long without a request. */
export const IDLE_LIMIT_MS = 30 * 60_000;

/** The httpOnly cookie that holds the (signed) time of the member's last request. */
export const SEEN_COOKIE = "lt_seen";

/**
 * True unless the last-seen cookie shows a request within the limit. A missing or unreadable cookie
 * counts as expired: every sign-in sets it and browsers drop it after a day, so without one the
 * member has been away longer than that.
 */
export async function idleExpired(cookie: string | null | undefined, key: string, now = Date.now()): Promise<boolean> {
  const seen = await readSignedTime(cookie, key);
  return seen === null || now - seen > IDLE_LIMIT_MS;
}

/** The signing key for timestamps: derived from the server-only secret key, never sent to browsers. */
export function timeKey(purpose: string): string {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is not set");
  return `${purpose}:${secret}`;
}
