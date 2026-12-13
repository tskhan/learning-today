"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { cleanText, LIMITS } from "@/lib/limits";
import { field, type FormState } from "@/lib/forms";
import { currentEmailProblem } from "@/lib/email-problems";
import { createAdminClient } from "@/lib/supabase/admin";

export async function updateProfile(_prev: FormState, fd: FormData): Promise<FormState> {
  const member = await requireMember();
  const fullName = cleanText(field(fd, "full_name"), LIMITS.name);
  if (!fullName) return { error: `Enter your full name (up to ${LIMITS.name} characters).` };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ full_name: fullName }).eq("id", member.id);
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: "Name saved." };
}

/** Saves the signed-in member's email switches (new class guides; replies, quotes and mentions; reminders). */
export async function setEmailSettings(_prev: FormState, fd: FormData): Promise<FormState> {
  const member = await requireMember();
  const settings = { email_new_classes: field(fd, "email_new_classes") === "on", email_replies: field(fd, "email_replies") === "on", email_reminders: field(fd, "email_reminders") === "on" };
  const turningOn = Object.values(settings).some(Boolean);
  const problem = turningOn ? await currentEmailProblem(member.id, member.email) : null;
  // Mail to this address bounced: sending again would bounce again and hurt the sending domain.
  if (problem?.kind === "bounced") return { error: "Emails to your address can't be delivered. Ask an admin to update your email address before turning emails back on." };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(settings).eq("id", member.id);
  if (error) return { error: friendlyError(error) };
  // They marked an email as spam, and now choose to get emails again: the problem is settled.
  if (problem?.kind === "complained") {
    const { error: clearError } = await createAdminClient().from("email_problems").delete().eq("user_id", member.id);
    if (clearError) return { error: friendlyError(clearError) };
  }
  revalidatePath("/profile");
  revalidatePath("/admin/members");
  return { ok: "Saved." };
}
