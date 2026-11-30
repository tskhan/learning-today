import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildReplyEmail } from "@/lib/reply-email";

const RESEND_URL = process.env.RESEND_API_URL ?? "https://api.resend.com/emails/batch";
const FROM = process.env.NOTIFY_FROM ?? "Batch 91 Portal <no-reply@learning-today.com>";

/**
 * Emails the members a new reply notified (the database made the notifications: the discussion's
 * author, and whoever was quoted), unless they're removed or turned reply emails off in Profile.
 * Best effort: runs after the reply is saved; a failure is logged, and the notice stays in the portal.
 */
export async function emailReplyNotifications(postId: number): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return;
  const admin = createAdminClient();
  const { data: notices } = await admin.from("notifications").select("user_id, kind, thread_id, actor_id").eq("post_id", postId);
  if (!notices?.length) return;
  const { data: post } = await admin.from("posts").select("body_md, thread:threads!posts_thread_id_fkey(id, title), author:profiles(full_name)").eq("id", postId).maybeSingle<{
    body_md: string; thread: { id: number; title: string } | null; author: { full_name: string } | null;
  }>();
  if (!post?.thread) return;
  const { data: people } = await admin.from("profiles").select("id, status, email_replies").in("id", notices.map((n) => n.user_id));
  const wanted = new Set((people ?? []).filter((p) => p.status === "active" && p.email_replies).map((p) => p.id as string));
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  const emails = [];
  for (const n of notices) {
    if (!wanted.has(n.user_id)) continue;
    const { data } = await admin.auth.admin.getUserById(n.user_id);
    if (!data.user?.email) continue;
    const mail = buildReplyEmail({
      kind: n.kind as "reply" | "quote",
      actor: post.author?.full_name ?? "A classmate",
      threadTitle: post.thread.title,
      body: post.body_md,
      link: `${site}/discussions/${post.thread.id}#post-${postId}`,
      profileLink: `${site}/profile#emails`,
    });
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
    console.error("emailReplyNotifications failed", e);
  }
}
