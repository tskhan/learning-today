import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildReplyEmail } from "@/lib/reply-email";
import { findMentions } from "@/lib/mentions";

const RESEND_URL = process.env.RESEND_API_URL ?? "https://api.resend.com/emails/batch";
const FROM = process.env.NOTIFY_FROM ?? "Batch 91 Portal <no-reply@learning-today.com>";

type Kind = "reply" | "quote" | "mention";

/**
 * After a new message (a reply, or a new discussion's opening post): records "@mention" notices
 * for classmates it names (the database already made reply and quote notices), then emails every
 * member it notified, unless they're removed or turned reply emails off in Profile.
 * Best effort: runs after the message is saved; failures are logged, notices stay in the portal.
 */
export async function notifyNewMessage(msg: { postId?: number; threadId: number }): Promise<void> {
  const admin = createAdminClient();
  const source = msg.postId
    ? await admin.from("posts").select("body_md, author_id, author:profiles(full_name)").eq("id", msg.postId).maybeSingle()
    : await admin.from("threads").select("body_md, author_id, author:profiles!threads_author_id_fkey(full_name)").eq("id", msg.threadId).maybeSingle();
  const { data: thread } = await admin.from("threads").select("id, title").eq("id", msg.threadId).maybeSingle();
  const message = source.data as { body_md: string; author_id: string | null; author: { full_name: string } | null } | null;
  if (!message || !thread) return;

  // Already notified about this message (as the discussion's author, or quoted): no second notice.
  const { data: existing } = msg.postId
    ? await admin.from("notifications").select("user_id, kind").eq("post_id", msg.postId)
    : { data: [] as Array<{ user_id: string; kind: string }> };
  const notices: Array<{ user_id: string; kind: Kind }> = (existing ?? []).map((n) => ({ user_id: n.user_id as string, kind: n.kind as Kind }));

  const { data: people } = await admin.from("profiles").select("id, full_name").eq("status", "active");
  // Two classmates can share a name: "@Ali Khan" then notifies both.
  const byName = new Map<string, string[]>();
  for (const p of people ?? []) {
    const key = String(p.full_name).toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), p.id as string]);
  }
  const mentioned = [...new Set(findMentions(message.body_md, [...new Set((people ?? []).map((p) => p.full_name as string))])
    .flatMap((name) => byName.get(name.toLowerCase()) ?? []))]
    .filter((id) => id !== message.author_id && !notices.some((n) => n.user_id === id));
  if (mentioned.length) {
    const { error } = await admin.from("notifications").insert(
      mentioned.map((user_id) => ({ user_id, kind: "mention", thread_id: msg.threadId, post_id: msg.postId ?? null, actor_id: message.author_id })),
    );
    if (error) console.error("notifyNewMessage: could not record mentions", error);
    else notices.push(...mentioned.map((user_id) => ({ user_id, kind: "mention" as const })));
  }
  await emailNotices(notices, {
    actor: message.author?.full_name ?? "A classmate",
    threadTitle: thread.title as string,
    body: message.body_md,
    link: `${process.env.NEXT_PUBLIC_SITE_URL}/discussions/${msg.threadId}${msg.postId ? `#post-${msg.postId}` : ""}`,
  });
}

async function emailNotices(notices: Array<{ user_id: string; kind: Kind }>, ctx: { actor: string; threadTitle: string; body: string; link: string }) {
  const key = process.env.RESEND_API_KEY;
  if (!key || !notices.length) return;
  const admin = createAdminClient();
  const { data: people } = await admin.from("profiles").select("id, status, email_replies").in("id", notices.map((n) => n.user_id));
  const wanted = new Set((people ?? []).filter((p) => p.status === "active" && p.email_replies).map((p) => p.id as string));
  const emails = [];
  for (const n of notices) {
    if (!wanted.has(n.user_id)) continue;
    const { data } = await admin.auth.admin.getUserById(n.user_id);
    if (!data.user?.email) continue;
    const mail = buildReplyEmail({ kind: n.kind, ...ctx, profileLink: `${process.env.NEXT_PUBLIC_SITE_URL}/profile#emails` });
    emails.push({ from: FROM, to: [data.user.email], ...mail });
  }
  if (!emails.length) return;
  try {
    const res = await fetch(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(emails),
    });
    if (!res.ok) throw new Error(`Resend answered ${res.status}: ${await res.text()}`);
  } catch (e) {
    console.error("notifyNewMessage: sending failed", e);
  }
}
