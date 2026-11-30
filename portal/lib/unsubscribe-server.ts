import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { timeKey } from "@/lib/session-idle";
import { readUnsubscribeToken } from "@/lib/unsubscribe";

/** The member an unsubscribe link is for (id and first name), or null for a bad link. */
export async function memberForToken(token: string | null | undefined): Promise<{ id: string; name: string; subscribed: boolean } | null> {
  const id = await readUnsubscribeToken(token, timeKey("unsubscribe"));
  if (!id) return null;
  const { data } = await createAdminClient().from("profiles").select("full_name, email_reminders").eq("id", id).maybeSingle();
  if (!data) return null;
  return { id, name: String(data.full_name).trim().split(/\s+/)[0], subscribed: Boolean(data.email_reminders) };
}

/** Turns progress reminders off for the member a valid link is for. True if the link was valid. */
export async function unsubscribe(token: string | null | undefined): Promise<boolean> {
  const id = await readUnsubscribeToken(token, timeKey("unsubscribe"));
  if (!id) return false;
  const { error } = await createAdminClient().from("profiles").update({ email_reminders: false }).eq("id", id);
  if (error) throw new Error(error.message);
  return true;
}
