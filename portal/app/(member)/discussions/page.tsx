import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatRelative } from "@/lib/time";
import { TOPICS, topicHref } from "@/lib/reactions";
import { Avatar } from "@/app/components/Avatar";
import { ExamPrepCard } from "@/app/components/ExamPrepCard";

export const metadata: Metadata = { title: "Discussions" };

const PAGE = 50;

interface Row {
  id: number;
  title: string;
  pinned: boolean;
  is_class_thread: boolean;
  last_activity_at: string;
  topic: string;
  author: { full_name: string } | null;
  class: { number: number } | null;
  posts: Array<{ count: number }>;
  answer_post_id: number | null;
}

const FILTERS = [
  { key: "", label: "All" },
  { key: "unanswered", label: "Unanswered" },
  { key: "solved", label: "Solved" },
  { key: "mine", label: "Mine" },
] as const;

/** Search words, made safe for a PostgREST filter (no commas, brackets or wildcards). */
const cleanQuery = (q: string) => q.replace(/[,()%*\\:"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);

export default async function DiscussionsPage({ searchParams }: {
  searchParams: Promise<{ show?: string; q?: string; topic?: string; pages?: string }>;
}) {
  const member = await requireMember();
  const params = await searchParams;
  const show = params.show ?? "";
  const q = cleanQuery(params.q ?? "");
  const topic = (TOPICS as readonly string[]).includes(params.topic ?? "") ? params.topic! : "";
  const pages = Math.min(20, Math.max(1, Number(params.pages) || 1));
  const limit = PAGE * pages;
  const supabase = await createClient();

  // Discussions whose replies mention the search words (searched separately, then combined).
  let replyHits: number[] = [];
  if (q) {
    const { data: hits } = await supabase.from("posts").select("thread_id").ilike("body_md", `%${q}%`).limit(500);
    replyHits = [...new Set((hits ?? []).map((h) => h.thread_id as number))];
  }

  let query = supabase
    .from("threads")
    .select("id, title, pinned, is_class_thread, last_activity_at, topic, answer_post_id, author:profiles!threads_author_id_fkey(full_name), class:classes(number), posts!posts_thread_id_fkey(count)")
    .order("pinned", { ascending: false })
    .order("last_activity_at", { ascending: false });
  if (q) query = query.or([`title.ilike.%${q}%`, `body_md.ilike.%${q}%`, ...(replyHits.length ? [`id.in.(${replyHits.join(",")})`] : [])].join(","));
  if (topic) query = query.eq("topic", topic);
  if (show === "mine") query = query.eq("author_id", member.id);
  if (show === "solved") query = query.not("answer_post_id", "is", null);
  if (show === "unanswered") query = query.eq("is_class_thread", false);

  const [{ data }, { data: classRows }] = await Promise.all([
    // Unanswered needs the reply counts, so it reads a larger batch and filters it here.
    query.limit(show === "unanswered" ? 500 : limit + 1).returns<Row[]>(),
    supabase.from("threads").select("id, class:classes(number), posts!posts_thread_id_fkey(count)").eq("is_class_thread", true).returns<Row[]>(),
  ]);
  const replyCount = (t: Row) => t.posts?.[0]?.count ?? 0;
  const matched = (data ?? []).filter((t) => (show === "unanswered" ? replyCount(t) === 0 : true));
  const threads = matched.slice(0, limit);
  const hasMore = matched.length > limit;
  // Unread counts for just the discussions on this page.
  const { data: activityRows } = threads.length
    ? await supabase.rpc("thread_activity", { p_thread_ids: threads.map((t) => t.id) })
    : { data: [] };
  const activity = new Map(((activityRows ?? []) as Array<{ thread_id: number; unread_count: number; is_new: boolean }>).map((a) => [a.thread_id, a]));
  const classThreads = (classRows ?? [])
    .filter((t): t is Row & { class: { number: number } } => t.class !== null)
    .sort((a, b) => b.class.number - a.class.number);

  const link = (over: Record<string, string>) => {
    const p = new URLSearchParams({ ...(show ? { show } : {}), ...(q ? { q } : {}), ...(topic ? { topic } : {}), ...over });
    for (const [k, v] of [...p]) if (!v) p.delete(k);
    const s = p.toString();
    return s ? `/discussions?${s}` : "/discussions";
  };
  const searching = Boolean(q || topic);
  const examArea = topic === "Exam preparation";

  return (
    <div className="stack">
      {examArea ? <p className="small"><Link href="/discussions">← All discussions</Link></p> : null}
      <div className="spread">
        <div>
          <h1>{examArea ? "Exam preparation" : "Discussions"}</h1>
          <p className="muted">
            {examArea
              ? "Ask anything about the exam, or share notes, links and tips with the batch."
              : "Ask the batch anything. Most active first."}
          </p>
        </div>
        <Link className="btn" href={examArea ? topicHref("/discussions/new", "Exam preparation") : "/discussions/new"}>
          {examArea ? "Ask or share" : "New discussion"}
        </Link>
      </div>
      {examArea ? (
        <p className="notice">
          New to the exam? The <a href="https://learning-today.com/exam-prep.html" target="_blank" rel="noopener">Exam 1 preparation page</a> has
          what it covers, a study plan and practice questions.
        </p>
      ) : (
        <ExamPrepCard />
      )}
      {/* Keyed by the search, so "Clear" (a link, not a reload) also empties the boxes. */}
      <form key={`${q}\n${topic}`} className="discussion-search row" action="/discussions" role="search">
        {show ? <input type="hidden" name="show" value={show} /> : null}
        <label className="sr-only" htmlFor="q">Search discussions</label>
        <input id="q" name="q" type="search" placeholder="Search titles, questions and replies" defaultValue={q} maxLength={80} />
        <label className="sr-only" htmlFor="topic">Topic</label>
        <select id="topic" name="topic" defaultValue={topic}>
          <option value="">All topics</option>
          {TOPICS.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <button type="submit" className="btn-quiet">Search</button>
        {searching ? <Link href={link({ q: "", topic: "" })} className="small">Clear</Link> : null}
      </form>
      <nav className="row filters" aria-label="Show">
        {FILTERS.map((f) => (
          <Link key={f.key} href={link({ show: f.key, pages: "" })} aria-current={show === f.key ? "page" : undefined} className="chip">
            {f.label}
          </Link>
        ))}
      </nav>
      <div className="split">
        {threads.length === 0 ? (
          <div className="card">
            <p>
              {examArea && !q && !show
                ? "Nothing here yet. Ask the first question, or share something that helped you."
                : searching
                ? "No discussion matches that. Try other words, or start a new discussion."
                : show === "unanswered"
                  ? "Every question has a reply. Nice work, batch."
                  : show === "solved"
                    ? "No discussion is marked solved yet."
                    : show === "mine"
                      ? "You haven't started a discussion yet."
                      : "No discussions yet. Start the first one."}
            </p>
          </div>
        ) : (
          <div className="stack" style={{ gap: "0.75rem" }}>
            <ul className="list threads thread-list">
              {threads.map((t) => {
                const replies = replyCount(t);
                const a = activity.get(t.id);
                const unread = a?.unread_count ?? 0;
                const fresh = a?.is_new ?? false;
                const author = t.author?.full_name ?? (t.is_class_thread ? "Batch 91 Portal" : "Former member");
                const showTopic = t.topic && t.topic !== "General";
                return (
                  <li key={t.id} className={`thread-row${unread || fresh ? " unread" : ""}`}>
                    <div className="thread-main">
                      {t.pinned || t.class || t.answer_post_id || unread || fresh || showTopic ? (
                        <div className="row">
                          {fresh ? <span className="badge badge-new">New</span> : null}
                          {unread ? <span className="badge badge-new">{unread} new</span> : null}
                          {t.answer_post_id ? <span className="badge badge-done">✓ Solved</span> : null}
                          {t.pinned ? <span className="badge badge-due">Pinned</span> : null}
                          {t.class ? <span className="badge">Class {t.class.number}</span> : null}
                          {showTopic ? <span className="badge badge-topic">{t.topic}</span> : null}
                        </div>
                      ) : null}
                      <Link href={`/discussions/${t.id}${unread ? "#new" : ""}`} className="thread-title">{t.title}</Link>
                      <p className="small muted thread-byline">
                        <Avatar name={author} size="sm" />
                        {author} · active {formatRelative(t.last_activity_at)}
                      </p>
                    </div>
                    <p className="reply-count">
                      <strong>{replies}</strong> <span>{replies === 1 ? "reply" : "replies"}</span>
                    </p>
                  </li>
                );
              })}
            </ul>
            {hasMore ? (
              <Link className="btn-quiet show-more" href={link({ pages: String(pages + 1) })} scroll={false}>Show more</Link>
            ) : null}
          </div>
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
