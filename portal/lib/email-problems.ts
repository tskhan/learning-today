import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { findUserByEmail } from "@/lib/email-confirmation";
import type { EmailProblem } from "@/lib/resend-webhook";

/**
 * A member's emails can't be delivered (a permanent bounce) or they marked one as spam: turn all
 * their portal emails off, so the sending domain's reputation isn't hurt by mailing them again,
 * and record why for Admin → Members. Addresses that aren't a member's are ignored.
 * Returns how many members it applied to.
 */
export async function recordEmailProblem(problem: EmailProblem): Promise<number> {
  const admin = createAdminClient();
  let applied = 0;
  for (const email of problem.addresses) {
    const user = await findUserByEmail(email);
    if (!user) continue;
    const { error: offError } = await admin
      .from("profiles")
      .update({ email_new_classes: false, email_replies: false, email_reminders: false })
      .eq("id", user.id);
    if (offError) throw new Error(offError.message);
    const { error } = await admin
      .from("email_problems")
      .upsert({ user_id: user.id, email, kind: problem.kind, detail: problem.detail, reported_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    applied += 1;
  }
  return applied;
}

/** The member's recorded email problem, if it's about the address they have now. */
export async function currentEmailProblem(userId: string, email: string): Promise<{ kind: "bounced" | "complained"; reported_at: string } | null> {
  const { data } = await createAdminClient().from("email_problems").select("email, kind, reported_at").eq("user_id", userId).maybeSingle();
  return data && data.email === email.toLowerCase() ? { kind: data.kind as "bounced" | "complained", reported_at: data.reported_at } : null;
}
