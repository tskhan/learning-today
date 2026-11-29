import "server-only";
import type { User } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildConfirmEmail, canSendAnotherCode } from "@/lib/confirm-email";

/** Same endpoint and sender as the class emails (lib/notify.ts); tests point it at a stand-in. */
const RESEND_URL = process.env.RESEND_API_URL ?? "https://api.resend.com/emails/batch";
const FROM = process.env.NOTIFY_FROM ?? "Batch 91 Portal <no-reply@learning-today.com>";

export type SendResult = { ok: true } | { error: "too-soon" | "already-confirmed" | "not-found" | "failed" };

/** Finds an account by email (the admin API has no direct lookup). */
export async function findUserByEmail(email: string): Promise<User | null> {
  const admin = createAdminClient();
  const wanted = email.trim().toLowerCase();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === wanted);
    if (hit) return hit;
    if (data.users.length < 1000) return null;
  }
}

/**
 * Emails a fresh 6-digit code and link to an account that joined with the join code but hasn't
 * confirmed its email yet. At most one a minute; a new code replaces the previous one.
 */
export async function sendConfirmationCode(user: User): Promise<SendResult> {
  if (user.email_confirmed_at) return { error: "already-confirmed" };
  if (!user.app_metadata?.joined_with_code || !user.email) return { error: "not-found" };
  if (!canSendAnotherCode(user.app_metadata.confirm_sent_at as string | undefined)) return { error: "too-soon" };

  const admin = createAdminClient();
  // Claim the minute first, so two quick clicks can't both send.
  await admin.auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, confirm_sent_at: new Date().toISOString() } });
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: user.email });
  if (error || !data.properties?.email_otp) {
    console.error("sendConfirmationCode: generateLink failed", error);
    return { error: "failed" };
  }
  const code = data.properties.email_otp;
  const link = `${process.env.NEXT_PUBLIC_SITE_URL}/auth/confirm?token_hash=${data.properties.hashed_token}&type=email`;
  const name = (user.user_metadata?.full_name as string | undefined)?.split(" ")[0] || "there";
  const mail = buildConfirmEmail({ name, code, link });

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[dev] RESEND_API_KEY is not set: confirmation code for ${user.email} is ${code}`);
      return { ok: true };
    }
    console.error("sendConfirmationCode: RESEND_API_KEY is not set (see portal/SETUP.md)");
    return { error: "failed" };
  }
  try {
    const res = await fetch(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify([{ from: FROM, to: [user.email], ...mail }]),
    });
    if (!res.ok) throw new Error(`Resend answered ${res.status}: ${await res.text()}`);
  } catch (e) {
    console.error("sendConfirmationCode: sending failed", e);
    // Let them ask again straight away.
    await admin.auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, confirm_sent_at: null } });
    return { error: "failed" };
  }
  return { ok: true };
}

/**
 * Activates an account the first time its email is confirmed: only accounts made by the join form
 * (joined_with_code) and only once (activated_at), so a removed member can't re-activate.
 */
export async function activateConfirmedJoiner(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.getUserById(userId);
  const user = data?.user;
  if (error || !user?.email_confirmed_at || !user.app_metadata?.joined_with_code || user.app_metadata.activated_at) return false;
  const { error: updateError } = await admin.from("profiles").update({ status: "active" }).eq("id", userId).eq("status", "removed");
  if (updateError) {
    console.error("activateConfirmedJoiner: could not activate", updateError);
    return false;
  }
  await admin.auth.admin.updateUserById(userId, { app_metadata: { ...user.app_metadata, activated_at: new Date().toISOString() } });
  return true;
}

/** What to tell the person for each reason a code wasn't sent. */
export const SEND_ERRORS: Record<Exclude<SendResult, { ok: true }>["error"], string> = {
  "too-soon": "Please wait a minute before asking for another code.",
  "already-confirmed": "This email is already confirmed. Log in instead.",
  "not-found": "We couldn't find an account waiting for confirmation with that email. Log in, or join the batch first.",
  failed: "We couldn't send the confirmation email just now. Please try \"Send a new code\" again in a few minutes.",
};
