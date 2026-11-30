import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildReminderEmail, reminderContent } from "@/lib/reminder-email";
import { timeKey } from "@/lib/session-idle";
import { unsubscribeToken } from "@/lib/unsubscribe";
import type { ClassRef } from "@/lib/status";

const RESEND_URL = process.env.RESEND_API_URL ?? "https://api.resend.com/emails/batch";
const FROM = process.env.NOTIFY_FROM ?? "Batch 91 Portal <no-reply@learning-today.com>";
const PER_CALL = 100;
const DAY = 24 * 60 * 60 * 1000;

/** Students who haven't signed in for longer than this get a reminder. */
export const INACTIVE_DAYS = 2;
/** Nobody is reminded twice within this long, even if the job runs again. */
const GAP_MS = 36 * 60 * 60 * 1000;

export type ReminderResult = { status: "sent"; count: number; skipped: number } | { status: "skipped"; reason: "no-key" } | { status: "failed"; reason: string };

interface ClassRow {
  id: number;
  number: number;
  title: string;
  class_date: string;
  homework: Array<{ id: number; title: string; deadline: string | null; handin_expected: boolean; position: number }>;
}

/**
 * Emails each student who hasn't signed in for over two days what's left: classes not reviewed and
 * homework not marked done (and which classes they have reviewed). Run twice a week by the
 * scheduled job (vercel.json). Students with nothing left, removed members, admins and anyone who
 * unsubscribed are left out; each send is recorded in profiles.reminded_at, so a repeated run
 * doesn't email anyone twice.
 */
export async function sendReminders(now: Date = new Date()): Promise<ReminderResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn("sendReminders: RESEND_API_KEY is not set, so no reminders were sent");
    return { status: "skipped", reason: "no-key" };
  }
  const admin = createAdminClient();
  const { data: people, error } = await admin.rpc("reminder_recipients", {
    inactive_before: new Date(now.getTime() - INACTIVE_DAYS * DAY).toISOString(),
    reminded_before: new Date(now.getTime() - GAP_MS).toISOString(),
  });
  if (error) return { status: "failed", reason: error.message };
  const recipients = (people ?? []) as Array<{ id: string; email: string; full_name: string; joined_at: string }>;
  if (!recipients.length) return { status: "sent", count: 0, skipped: 0 };

  const classesRes = await admin
    .from("classes")
    .select("id, number, title, class_date, homework(id, title, deadline, handin_expected, position)")
    .eq("status", "published")
    .returns<ClassRow[]>();
  if (classesRes.error) return { status: "failed", reason: classesRes.error.message };
  const classes: ClassRef[] = (classesRes.data ?? []).map((c) => ({
    id: c.id,
    number: c.number,
    title: c.title,
    classDate: c.class_date,
    homework: [...(c.homework ?? [])]
      .sort((a, b) => a.position - b.position || a.id - b.id)
      .map((h) => ({ id: h.id, classId: c.id, classNumber: c.number, title: h.title, deadline: h.deadline, handinExpected: h.handin_expected })),
  }));

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://portal.learning-today.com";
  const tokenKey = timeKey("unsubscribe");
  const gapStart = new Date(now.getTime() - GAP_MS).toISOString();
  let sent = 0;
  for (let i = 0; i < recipients.length; i += PER_CALL) {
    const group = recipients.slice(i, i + PER_CALL);
    const ids = group.map((r) => r.id);
    const [reviews, done] = await Promise.all([
      allRows<{ user_id: string; class_id: number }>((from, to) => admin.from("class_reviews").select("user_id, class_id").in("user_id", ids).order("user_id").order("class_id").range(from, to)),
      allRows<{ user_id: string; homework_id: number }>((from, to) => admin.from("homework_status").select("user_id, homework_id").in("user_id", ids).order("user_id").order("homework_id").range(from, to)),
    ]);
    const reviewedBy = byUser(reviews.map((r) => [r.user_id, r.class_id]));
    const doneBy = byUser(done.map((r) => [r.user_id, r.homework_id]));

    const emails: Array<{ id: string; mail: Record<string, unknown> }> = [];
    for (const r of group) {
      const content = reminderContent(classes, reviewedBy.get(r.id) ?? new Set(), doneBy.get(r.id) ?? new Set(), r.joined_at, now);
      if (!content) continue;
      const token = encodeURIComponent(await unsubscribeToken(r.id, tokenKey));
      const mail = buildReminderEmail({ name: r.full_name, content, siteUrl, unsubscribeLink: `${siteUrl}/unsubscribe?t=${token}` });
      emails.push({
        id: r.id,
        mail: {
          from: FROM,
          to: [r.email],
          ...mail,
          // Lets Gmail and others show their own "Unsubscribe" button, which works in one click.
          headers: { "List-Unsubscribe": `<${siteUrl}/api/unsubscribe?t=${token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        },
      });
    }
    if (!emails.length) continue;

    // Claim first (only those not reminded since the gap), so two overlapping runs can't both send.
    const { data: claimed, error: claimError } = await admin
      .from("profiles")
      .update({ reminded_at: now.toISOString() })
      .in("id", emails.map((e) => e.id))
      .or(`reminded_at.is.null,reminded_at.lt.${gapStart}`)
      .select("id");
    if (claimError) return { status: "failed", reason: claimError.message };
    const mine = new Set((claimed ?? []).map((c) => c.id as string));
    const batch = emails.filter((e) => mine.has(e.id));
    if (!batch.length) continue;
    try {
      const res = await fetch(RESEND_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(batch.map((e) => e.mail)),
      });
      if (!res.ok) throw new Error(`Resend answered ${res.status}: ${await res.text()}`);
      sent += batch.length;
    } catch (e) {
      // Undo the claim so the next run tries these members again.
      await admin.from("profiles").update({ reminded_at: null }).in("id", batch.map((b) => b.id)).eq("reminded_at", now.toISOString());
      console.error("sendReminders: sending failed", e);
      return { status: "failed", reason: e instanceof Error ? e.message : String(e) };
    }
  }
  return { status: "sent", count: sent, skipped: recipients.length - sent };
}

function byUser(pairs: Array<[string, number]>): Map<string, Set<number>> {
  const map = new Map<string, Set<number>>();
  for (const [k, v] of pairs) map.set(k, (map.get(k) ?? new Set()).add(v));
  return map;
}

/** Every row of a query, 1000 at a time (the database's limit per request). */
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as T[]));
    if ((data ?? []).length < 1000) return rows;
  }
}
