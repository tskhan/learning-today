import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildClassEmail } from "@/lib/class-email";
import { allRows } from "@/lib/all-rows";
import { userEmails } from "@/lib/user-emails";
import { batchKey, BETWEEN_CALLS_MS, FROM, PER_CALL, pause, sendBatch, siteUrl as portalUrl } from "@/lib/resend";


export type NotifyResult =
  | { status: "sent"; count: number }
  | { status: "skipped"; reason: "no-key" | "already-sent" | "not-published" }
  | { status: "failed"; reason: string };

interface ClassRow {
  number: number;
  title: string;
  class_date: string;
  summary_md: string;
  homework: Array<{ id: number; title: string; deadline: string | null; position: number }>;
}

/** Emails of active members who want class emails (emails live in Supabase Auth, not in profiles). */
async function recipients(exclude?: string): Promise<string[]> {
  const admin = createAdminClient();
  const profiles = await allRows<{ id: string }>((from, to) => admin.from("profiles").select("id").eq("status", "active").eq("email_new_classes", true).order("id").range(from, to));
  const ids = profiles.map((p) => p.id).filter((id) => id !== exclude);
  return (await userEmails(ids)).map((u) => u.email);
}

/**
 * Emails every member (who hasn't turned it off) that a class guide is up. Each class is announced
 * once: the class is "claimed" by setting notified_at first, so two saves can't both send. If the
 * first send fails, the claim is undone so an admin can try again from Admin → Classes.
 */
export async function notifyNewClass(classId: number, opts: { exclude?: string } = {}): Promise<NotifyResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn("notifyNewClass: RESEND_API_KEY is not set, so no class email was sent (see portal/SETUP.md)");
    return { status: "skipped", reason: "no-key" };
  }
  const admin = createAdminClient();
  const claimedAt = new Date().toISOString();
  const { data: cls, error: claimError } = await admin
    .from("classes")
    .update({ notified_at: claimedAt })
    .eq("id", classId)
    .eq("status", "published")
    .is("notified_at", null)
    .select("number, title, class_date, summary_md, homework(id, title, deadline, position)")
    .maybeSingle<ClassRow>();
  if (claimError) return { status: "failed", reason: claimError.message };
  if (!cls) {
    const { data: row } = await admin.from("classes").select("status").eq("id", classId).maybeSingle();
    return { status: "skipped", reason: row?.status === "published" ? "already-sent" : "not-published" };
  }

  const release = () => admin.from("classes").update({ notified_at: null }).eq("id", classId).eq("notified_at", claimedAt);
  // Once any batch went out, the claim stays even if a later one fails: retrying would email
  // those members twice.
  let sentAny = false;
  try {
    const to = await recipients(opts.exclude);
    const siteUrl = portalUrl();
    const email = buildClassEmail(
      {
        number: cls.number,
        title: cls.title,
        classDate: cls.class_date,
        summaryMd: cls.summary_md,
        homework: [...cls.homework].sort((a, b) => a.position - b.position || a.id - b.id),
      },
      siteUrl,
    );
    for (let i = 0; i < to.length; i += PER_CALL) {
      // One email per member (no shared To/CC list, so nobody sees anyone else's address).
      const batch = to.slice(i, i + PER_CALL).map((address) => ({
        from: FROM,
        to: [address],
        subject: email.subject,
        html: email.html,
        text: email.text,
        headers: { "List-Unsubscribe": `<${siteUrl}/profile#emails>` },
      }));
      if (i > 0) await pause(BETWEEN_CALLS_MS);
      try {
        await sendBatch(key, batch, batchKey(`class-${classId}`, batch.map((b) => b.to[0])));
      } catch (e) {
        const detail = e instanceof Error ? e.message : String(e);
        console.error("notifyNewClass: Resend refused the emails", { classId, detail });
        // Nothing went out yet: undo the claim so it can be retried. (Later batches: keep it, to never double-send.)
        if (!sentAny) await release();
        return { status: "failed", reason: detail };
      }
      sentAny = true;
    }
    return { status: "sent", count: to.length };
  } catch (e) {
    console.error("notifyNewClass failed", e);
    if (!sentAny) await release();
    return { status: "failed", reason: e instanceof Error ? e.message : String(e) };
  }
}
