import { summarize, type ClassRef, type HomeworkRef } from "@/lib/status";
import { formatDateTime } from "@/lib/time";

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export interface ReminderContent {
  reviewed: ClassRef[];
  unreviewed: ClassRef[];
  overdue: HomeworkRef[];
  due: HomeworkRef[];
  catchup: HomeworkRef[];
}

/**
 * What a member's reminder lists: classes reviewed and not (oldest unreviewed first), and homework
 * not marked done (overdue, then due, then optional catch-up). Null when there's nothing left to do,
 * so nobody gets a reminder about nothing.
 */
export function reminderContent(classes: ClassRef[], reviewed: Set<number>, done: Set<number>, joinedAt: string, now: Date): ReminderContent | null {
  const p = summarize(classes, reviewed, done, joinedAt, now);
  const byNumber = (a: ClassRef, b: ClassRef) => a.number - b.number;
  const content = {
    reviewed: classes.filter((c) => reviewed.has(c.id)).sort(byNumber),
    unreviewed: classes.filter((c) => !reviewed.has(c.id)).sort(byNumber),
    overdue: p.overdue,
    due: p.due,
    catchup: p.catchup,
  };
  const left = content.unreviewed.length + content.overdue.length + content.due.length + content.catchup.length;
  return left ? content : null;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The twice-weekly "here's where you are" email, with a link to stop these emails. */
export function buildReminderEmail({ name, content, siteUrl, unsubscribeLink }: {
  name: string;
  content: ReminderContent;
  siteUrl: string;
  unsubscribeLink: string;
}): { subject: string; text: string; html: string } {
  const first = name.trim().split(/\s+/)[0] || "there";
  const { reviewed, unreviewed, overdue, due, catchup } = content;
  const homeworkLeft = overdue.length + due.length;
  const parts = [
    unreviewed.length ? plural(unreviewed.length, "class to review", "classes to review") : "",
    homeworkLeft ? `${homeworkLeft} homework to do` : "",
  ].filter(Boolean);
  const subject = parts.length ? `Batch 91: ${parts.join(", ")}` : "Batch 91: optional catch-up homework";
  const total = reviewed.length + unreviewed.length;
  const lead = `Hi ${first}, here's where you are in Batch 91. You've reviewed ${reviewed.length} of ${total} ${total === 1 ? "class" : "classes"}.`;
  const classLink = (c: ClassRef) => `${siteUrl}/classes/${c.number}`;
  const hwLine = (h: HomeworkRef) => `Class ${h.classNumber}: ${h.title}${h.deadline ? ` (due ${formatDateTime(h.deadline)})` : ""}`;

  const sections: Array<{ title: string; items: Array<{ text: string; link?: string }> }> = [
    { title: "Not reviewed yet", items: unreviewed.map((c) => ({ text: `Class ${c.number}: ${c.title}`, link: classLink(c) })) },
    { title: "Overdue homework", items: overdue.map((h) => ({ text: hwLine(h), link: `${siteUrl}/classes/${h.classNumber}` })) },
    { title: "Homework to do", items: due.map((h) => ({ text: hwLine(h), link: `${siteUrl}/classes/${h.classNumber}` })) },
    { title: "Optional catch-up homework (from before you joined)", items: catchup.map((h) => ({ text: hwLine(h), link: `${siteUrl}/classes/${h.classNumber}` })) },
    { title: "Reviewed", items: reviewed.length ? [{ text: reviewed.map((c) => `Class ${c.number}`).join(", ") }] : [] },
  ].filter((s) => s.items.length);

  const text = [
    lead,
    "",
    ...sections.flatMap((s) => [s.title, ...s.items.map((i) => `- ${i.text}${i.link ? `: ${i.link}` : ""}`), ""]),
    "Times are Pakistan time.",
    `Open the portal: ${siteUrl}`,
    "",
    `You get this because you haven't signed in for a few days. Stop these emails: ${unsubscribeLink}`,
  ].join("\n");

  const heading = "margin:20px 0 6px;font-size:13px;letter-spacing:1px;text-transform:uppercase;color:#626262;";
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;padding:24px 12px;background:#ededed;font-family:Arial,Helvetica,sans-serif;color:#222222;">
<div style="max-width:560px;margin:0 auto;background:#f6f6f6;border:1px solid #cfcfcf;border-radius:8px;padding:24px;">
<p style="margin:0;font-size:15px;line-height:1.5;">${escape(lead)}</p>
${sections
  .map(
    (s) => `<p style="${heading}">${escape(s.title)}</p>
<ul style="margin:0;padding-left:20px;font-size:15px;line-height:1.6;">${s.items
      .map((i) => `<li>${i.link ? `<a href="${escape(i.link)}" style="color:#a34e00;">${escape(i.text)}</a>` : escape(i.text)}</li>`)
      .join("")}</ul>`,
  )
  .join("\n")}
<p style="margin:20px 0 0;font-size:13px;color:#626262;">Times are Pakistan time.</p>
<p style="margin:20px 0 0;"><a href="${escape(siteUrl)}" style="display:inline-block;background:#c45f00;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;letter-spacing:1px;text-transform:uppercase;padding:12px 20px;border-radius:2px;">Open the portal</a></p>
</div>
<p style="max-width:560px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#626262;text-align:center;">You get this because you haven't signed in for a few days. <a href="${escape(unsubscribeLink)}" style="color:#626262;">Unsubscribe from these reminders</a>.</p>
</body></html>`;
  return { subject, text, html };
}
