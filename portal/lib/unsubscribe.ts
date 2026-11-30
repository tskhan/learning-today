import { hmac, sameText } from "@/lib/signed-time";

/**
 * The token in a reminder email's unsubscribe link: "<member id>.<signature>". It works without
 * signing in and never expires (an old email's link must still work), but can't be made up or
 * changed to unsubscribe someone else. The key comes from the server's secret (see timeKey).
 */
export async function unsubscribeToken(userId: string, key: string): Promise<string> {
  return `${userId}.${await hmac(`reminders:${userId}`, key)}`;
}

/** The member id in a valid token, or null. */
export async function readUnsubscribeToken(token: string | null | undefined, key: string): Promise<string | null> {
  const m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{20,})$/.exec(token ?? "");
  if (!m) return null;
  return sameText(await hmac(`reminders:${m[1]}`, key), m[2]) ? m[1] : null;
}
