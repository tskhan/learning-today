import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatRelative } from "@/lib/time";

export const metadata: Metadata = { title: "Discussions" };

interface Row {
  id: number;
  title: string;
  pinned: boolean;
  is_class_thread: boolean;
  last_activity_at: string;
  author: { full_name: string } | null;
  class: { number: number } | null;
  posts: Array<{ count: number }>;
  answer_post_id: number | null;
}

const FILTERS = [
  { key: "", label: "All" },
  { key: "unanswered", label: "Unanswered" },
  { key: "solved", label: "Solved" },
] as const;

export default async function DiscussionsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireMember();
  const { show = "" } = await searchParams;
  const supabase = await createClient();
  const [{ data }, { data: activityRows }] = await Promise.all([
    supabase
      .from("threads")
      .select("id, title, pinned, is_class_thread, last_activity_at, answer_post_id, author:profiles!threads_author_id_fkey(full_name), class:classes(number), posts!posts_thread_id_fkey(count)")
      .order("pinned", { ascending: false })
      .order("last_activity_at", { ascending: false })
      .limit(200)
      .returns<Row[]>(),
    supabase.rpc("thread_activity"),
  ]);
  const all = data ?? [];
  const activity = new Map(((activityRows ?? []) as Array<{ thread_id: number; unread_count: number; is_new: boolean }>).map((a) => [a.thread_id, a]));
  const replyCount = (t: Row) => t.posts?.[0]?.count ?? 0;
  // Unanswered: someone's question with no replies yet (class threads are opened by the portal, so left out).
  const threads = all.filter((t) =>
    show === "unanswered" ? replyCount(t) === 0 && !t.is_class_thread : show === "solved" ? t.answer_post_id !== null : true);
  const classThreads = all
    .filter((t): t is Row & { class: { number: number } } => t.class !== null)
    .sort((a, b) => b.class.number - a.class.number);

  return (
    <div className="stack">
      <div className="spread">
        <div>
          <h1>Discussions</h1>
          <p className="muted">Ask the batch anything. Most active first.</p>
        </div>
        <Link className="btn" href="/discussions/new">New discussion</Link>
      </div>
      <nav className="row filters" aria-label="Show">
        {FILTERS.map((f) => (
          <Link key={f.key} href={f.key ? `/discussions?show=${f.key}` : "/discussions"} aria-current={show === f.key ? "page" : undefined} className="chip">
            {f.label}
          </Link>
        ))}
      </nav>
      <div className="split">
        {threads.length === 0 ? (
          <div className="card">
            <p>{show === "unanswered" ? "Every question has a reply. Nice work, batch." : show === "solved" ? "No discussion is marked solved yet." : "No discussions yet. Start the first one."}</p>
          </div>
        ) : (
          <ul className="list threads thread-list">
            {threads.map((t) => {
              const replies = replyCount(t);
              const a = activity.get(t.id);
              const unread = a?.unread_count ?? 0;
              const fresh = a?.is_new ?? false;
              return (
                <li key={t.id} className={`thread-row${unread || fresh ? " unread" : ""}`}>
                  <div className="thread-main">
                    {t.pinned || t.class || t.answer_post_id || unread || fresh ? (
                      <div className="row">
                        {fresh ? <span className="badge badge-new">New</span> : null}
                        {unread ? <span className="badge badge-new">{unread} new</span> : null}
                        {t.answer_post_id ? <span className="badge badge-done">✓ Solved</span> : null}
                        {t.pinned ? <span className="badge badge-due">Pinned</span> : null}
                        {t.class ? <span className="badge">Class {t.class.number}</span> : null}
                      </div>
                    ) : null}
                    <Link href={`/discussions/${t.id}${unread ? "#new" : ""}`} className="thread-title">{t.title}</Link>
                    <p className="small muted">
                      {t.author?.full_name ?? (t.is_class_thread ? "Batch 91 Portal" : "Former member")} · active {formatRelative(t.last_activity_at)}
                    </p>
                  </div>
                  <p className="reply-count">
                    <strong>{replies}</strong> <span>{replies === 1 ? "reply" : "replies"}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        <aside>
          {classThreads.length > 0 ? (
            <section className="card">
              <h2>Class questions</h2>
              <p className="small muted">Stuck on something from a class? Ask in that class&apos;s own thread.</p>
              <ul className="side-list">
                {classThreads.map((t) => {
                  const replies = replyCount(t);
                  return (
                    <li key={t.id} className="side-row">
                      <Link href={`/discussions/${t.id}`}>Class {t.class.number}</Link>
                      <span className="small muted">{replies} {replies === 1 ? "reply" : "replies"}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
