import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildReplyEmail } from "@/lib/reply-email";
import { findMentions } from "@/lib/mentions";
import { BETWEEN_CALLS_MS, FROM, PER_CALL, pause, sendBatch, siteUrl } from "@/lib/resend";
import { userEmails } from "@/lib/user-emails";

/** At most this many classmates are notified for @mentions in one message (each may get an email). */
const MAX_MENTIONS = 10;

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
  const { data: thread } = await admin.from("threads").select("id, title, is_class_thread, class:classes(status)").eq("id", msg.threadId).maybeSingle();
  const message = source.data as { body_md: string; author_id: string | null; author: { full_name: string } | null } | null;
  if (!message || !thread) return;
  // A draft class's question thread is for admins only: nobody else is mentioned or emailed from it.
  const adminsOnly = thread.is_class_thread && thread.class?.status !== "published";

  // Already notified about this message (as the discussion's author, or quoted): no second notice.
  const { data: existing } = msg.postId
    ? await admin.from("notifications").select("user_id, kind").eq("post_id", msg.postId)
    : { data: [] as Array<{ user_id: string; kind: string }> };
  const notices: Array<{ user_id: string; kind: Kind }> = (existing ?? []).map((n) => ({ user_id: n.user_id as string, kind: n.kind as Kind }));

  const { data: people } = await admin.from("profiles").select("id, full_name, role").eq("status", "active");
  const admins = new Set((people ?? []).filter((p) => p.role === "admin").map((p) => p.id as string));
  // Two classmates can share a name: "@Ali Khan" then notifies both.
  const byName = new Map<string, string[]>();
  for (const p of people ?? []) {
    const key = String(p.full_name).toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), p.id as string]);
  }
  const mentioned = [...new Set(findMentions(message.body_md, [...new Set((people ?? []).map((p) => p.full_name as string))])
    .flatMap((name) => byName.get(name.toLowerCase()) ?? []))]
    .filter((id) => id !== message.author_id && !notices.some((n) => n.user_id === id) && (!adminsOnly || admins.has(id)))
    .slice(0, MAX_MENTIONS);
  if (mentioned.length) {
    const { error } = await admin.from("notifications").insert(
      mentioned.map((user_id) => ({ user_id, kind: "mention", thread_id: msg.threadId, post_id: msg.postId ?? null, actor_id: message.author_id })),
    );
    if (error) console.error("notifyNewMessage: could not record mentions", error);
    else notices.push(...mentioned.map((user_id) => ({ user_id, kind: "mention" as const })));
  }
  await emailNotices(adminsOnly ? notices.filter((n) => admins.has(n.user_id)) : notices, {
    actor: message.author?.full_name ?? "A classmate",
    threadTitle: thread.title as string,
    body: message.body_md,
    link: `${siteUrl()}/discussions/${msg.threadId}${msg.postId ? `#post-${msg.postId}` : ""}`,
  }, `reply-${msg.postId ? `post-${msg.postId}` : `thread-${msg.threadId}`}`);
}

async function emailNotices(notices: Array<{ user_id: string; kind: Kind }>, ctx: { actor: string; threadTitle: string; body: string; link: string }, idempotencyKey: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key || !notices.length) return;
  const admin = createAdminClient();
  try {
    const { data: people } = await admin.from("profiles").select("id, status, email_replies").in("id", notices.map((n) => n.user_id));
    const wanted = new Set((people ?? []).filter((p) => p.status === "active" && p.email_replies).map((p) => p.id as string));
    const addresses = new Map((await userEmails([...wanted])).map((u) => [u.id, u.email]));
    const profileLink = `${siteUrl()}/profile#emails`;
    const emails = notices
      .filter((n) => addresses.has(n.user_id))
      .map((n) => ({ from: FROM, to: [addresses.get(n.user_id)!], ...buildReplyEmail({ kind: n.kind, ...ctx, profileLink }) }));
    for (let i = 0; i < emails.length; i += PER_CALL) {
      if (i > 0) await pause(BETWEEN_CALLS_MS);
      await sendBatch(key, emails.slice(i, i + PER_CALL), `${idempotencyKey}-${i}`);
    }
  } catch (e) {
    console.error("notifyNewMessage: sending failed", e);
  }
}
