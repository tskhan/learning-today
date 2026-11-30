import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Wrong passwords allowed before logging in pauses. Per account (from one network address), so a
 * guessing run against one student stops after a few tries without locking that student out on
 * other networks; and per network address, so one address can't try password after password
 * across many accounts. Students on the same mobile network share an address, so that limit is
 * generous.
 */
export const LOGIN_LIMIT = { perAccount: 10, perNetwork: 50, minutes: 15 } as const;

/** The email as stored in the failure log: a SHA-256 hash, never the address itself. */
export function emailHash(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

/**
 * True when this address has used up its wrong passwords for now (for this account, or overall).
 * If the check itself fails (for example the table is missing), logging in is allowed and the
 * problem is logged, so a database hiccup never locks the whole batch out.
 */
export async function tooManyFailedLogins(admin: SupabaseClient, ip: string, email: string, now: Date = new Date()): Promise<boolean> {
  const since = new Date(now.getTime() - LOGIN_LIMIT.minutes * 60_000).toISOString();
  const recent = () => admin.from("login_failures").select("id", { count: "exact", head: true }).eq("ip", ip).gt("attempted_at", since);
  const [account, network] = await Promise.all([recent().eq("email_hash", emailHash(email)), recent()]);
  const error = account.error ?? network.error;
  if (error) {
    console.error("logIn: could not check failed logins", error);
    return false;
  }
  return (account.count ?? 0) >= LOGIN_LIMIT.perAccount || (network.count ?? 0) >= LOGIN_LIMIT.perNetwork;
}

/** Records one wrong password, and clears records older than a day. */
export async function recordFailedLogin(admin: SupabaseClient, ip: string, email: string, now: Date = new Date()): Promise<void> {
  const { error } = await admin.from("login_failures").insert({ ip, email_hash: emailHash(email) });
  if (error) console.error("logIn: could not record a failed login", error);
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60_000).toISOString();
  await admin.from("login_failures").delete().lt("attempted_at", dayAgo);
}
