import { readSignedTime } from "@/lib/signed-time";

/** A signed-in member is signed out after this long without a request. */
export const IDLE_LIMIT_MS = 30 * 60_000;

/** The httpOnly cookie that holds the (signed) time of the member's last request. */
export const SEEN_COOKIE = "lt_seen";

/**
 * The httpOnly cookie a password-reset link sets: choosing a new password needs one that is under
 * RECOVERY_LIMIT_MS old and was signed for this member (so a signed-in browser left open can't
 * be used to change the password without the old one or the email).
 */
export const RECOVERY_COOKIE = "lt_recovery";
export const RECOVERY_LIMIT_MS = 15 * 60_000;

/** The key a member's recovery cookie is signed with. */
export function recoveryKey(userId: string): string {
  return timeKey(`recovery:${userId}`);
}

/**
 * True unless the last-seen cookie shows a request within the limit. A missing or unreadable cookie
 * counts as expired: every sign-in sets it and browsers drop it after a day, so without one the
 * member has been away longer than that.
 */
export async function idleExpired(cookie: string | null | undefined, key: string, now = Date.now()): Promise<boolean> {
  const seen = await readSignedTime(cookie, key);
  return seen === null || now - seen > IDLE_LIMIT_MS;
}

/**
 * The signing key for timestamps and unsubscribe links, never sent to browsers: APP_SIGNING_SECRET,
 * or SUPABASE_SECRET_KEY when that isn't set. With its own secret, rotating the Supabase key no
 * longer breaks the unsubscribe links in emails already sent.
 */
export function timeKey(purpose: string): string {
  const secret = process.env.APP_SIGNING_SECRET || process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("APP_SIGNING_SECRET (or SUPABASE_SECRET_KEY) is not set");
  return `${purpose}:${secret}`;
}

/**
 * The key links were signed with before APP_SIGNING_SECRET was set (derived from
 * SUPABASE_SECRET_KEY), or null when there is no older key. Unsubscribe links never expire, so
 * links in emails sent before the switch keep working.
 */
export function previousTimeKey(purpose: string): string | null {
  const app = process.env.APP_SIGNING_SECRET;
  const supabase = process.env.SUPABASE_SECRET_KEY;
  return app && supabase && app !== supabase ? `${purpose}:${supabase}` : null;
}
