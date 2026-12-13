import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatRelative } from "@/lib/time";
import { markAllNotificationsRead } from "@/app/(member)/discussions/actions";
import { SubmitButton } from "@/app/components/SubmitButton";

export const metadata: Metadata = { title: "Notifications" };

interface Notice {
  id: number;
  kind: "reply" | "quote" | "mention";
  thread_id: number;
  post_id: number | null;
  created_at: string;
  read_at: string | null;
  actor: { full_name: string } | null;
  thread: { title: string } | null;
}

/** Replies to your discussions and replies that quote you, newest first. Opening one marks it read. */
export default async function NotificationsPage() {
  const member = await requireMember();
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, thread_id, post_id, created_at, read_at, actor:profiles!notifications_actor_id_fkey(full_name), thread:threads(title)")
    .eq("user_id", member.id)
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<Notice[]>();
  const notices = data ?? [];
  const unread = notices.filter((n) => !n.read_at).length;
  return (
    <div className="stack narrow">
      <div className="spread">
        <div>
          <h1>Notifications</h1>
          <p className="muted">Replies to your discussions, replies that quote you, and messages that mention you.</p>
        </div>
        {unread ? (
          <form action={markAllNotificationsRead}>
            <SubmitButton className="btn-quiet">Mark all as read</SubmitButton>
          </form>
        ) : null}
      </div>
      {notices.length === 0 ? (
        <div className="card"><p>Nothing yet. When someone replies to your discussion or quotes you, it shows up here.</p></div>
      ) : (
        <ul className="notice-list">
          {notices.map((n) => {
            const who = n.actor?.full_name ?? "A former member";
            const title = n.thread?.title ?? "a discussion";
            const text = { reply: `${who} replied to your discussion "${title}"`, quote: `${who} quoted you in "${title}"`, mention: `${who} mentioned you in "${title}"` }[n.kind];
            return (
              <li key={n.id}>
                <Link className={`notice${n.read_at ? "" : " unread"}`} href={`/notifications/open/${n.id}`}>
                  <span>{text}</span>
                  <span className="small muted"> · {formatRelative(n.created_at)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <p className="small muted">Email for these can be turned on or off in your <Link href="/profile#emails">profile</Link>.</p>
    </div>
  );
}
