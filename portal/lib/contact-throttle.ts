import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * How many contact messages are let through. The daily total keeps a flood from using up the
 * 100 emails a day on Resend's free plan, which the portal needs for sign-up codes.
 */
export const CONTACT_LIMIT = { perAddressPerHour: 5, totalPerDay: 20 } as const;

const PREFIX = "contact:";
const HOUR = 60 * 60_000;

/**
 * Counts one message in signup_attempts (under its own key, so it never uses up anyone's join-code
 * tries) and returns its id, or null when a limit is reached. The row goes in before counting, so
 * messages sent at the same moment can't slip past together. Throws if the database can't answer.
 */
export async function claimContactSlot(admin: SupabaseClient, ip: string, now = Date.now()): Promise<number | null> {
  const ago = (ms: number) => new Date(now - ms).toISOString();
  const { error: clearError } = await admin.from("signup_attempts").delete().lt("attempted_at", ago(24 * HOUR));
  if (clearError) throw clearError;
  const key = PREFIX + ip;
  const { data, error } = await admin.from("signup_attempts").insert({ ip: key }).select("id").single();
  if (error) throw error;

  const rows = () => admin.from("signup_attempts").select("id", { count: "exact", head: true });
  const [mine, all] = await Promise.all([
    rows().eq("ip", key).gt("attempted_at", ago(HOUR)),
    rows().like("ip", `${PREFIX}%`),
  ]);
  if (mine.error || all.error) {
    await releaseContactSlot(admin, data.id);
    throw mine.error ?? all.error;
  }
  if ((mine.count ?? 0) > CONTACT_LIMIT.perAddressPerHour || (all.count ?? 0) > CONTACT_LIMIT.totalPerDay) {
    await releaseContactSlot(admin, data.id);
    return null;
  }
  return data.id;
}

/** Gives a message's place back, for one that was refused or couldn't be sent. */
export async function releaseContactSlot(admin: SupabaseClient, id: number): Promise<void> {
  const { error } = await admin.from("signup_attempts").delete().eq("id", id);
  if (error) console.error("contact: could not release a message's place", error);
}
