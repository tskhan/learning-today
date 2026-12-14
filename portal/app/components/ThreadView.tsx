import Link from "next/link";
import { notFound } from "next/navigation";
import type { Member } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatRelative } from "@/lib/time";
import { deletePost, setAnswer, setPinned } from "@/app/(member)/discussions/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { Markdown } from "./Markdown";
import { ReplyForm } from "./ReplyForm";
import { EditPostForm } from "./EditPostForm";
import { ConfirmButton } from "./ConfirmButton";
import { PostImages } from "./PostImages";
import { excerpt } from "@/lib/markdown";
import { signedImageUrls } from "@/lib/images-server";
import type { AttachedImage } from "@/lib/images";
import { Avatar } from "./Avatar";
import { ReactionBar, type ReactionSummary } from "./ReactionBar";
import { REACTIONS } from "@/lib/reactions";
import { SubmitButton } from "./SubmitButton";

interface Author { full_name: string }
interface PostRow { id: number; author_id: string | null; body_md: string; images: string[]; created_at: string; edited_at: string | null; author: Author | null; reply_to?: number | null; quoted?: boolean }
interface ThreadRow extends Omit<PostRow, "author"> {
  title: string;
  pinned: boolean;
  is_class_thread: boolean;
  class_id: number | null;
  author: Author | null;
  class: { number: number; title: string } | null;
  answer_post_id: number | null;
}

const authorName = (post: PostRow, systemPost = false) => post.author?.full_name ?? (systemPost ? "Batch 91 Portal" : "Former member");

/** The quoted message shown at the top of a reply, linking back to it. */
function QuoteBox({ post, quotedPost }: { post: PostRow; quotedPost: PostRow | undefined }) {
  if (!post.quoted) return null;
  if (!quotedPost) return <p className="quote quote-gone">Original message was deleted</p>;
  const text = excerpt(quotedPost.body_md) || (quotedPost.images.length ? "📷 Picture" : "");
  return (
    <a className="quote" href={`#post-${quotedPost.id}`}>
      <strong>{authorName(quotedPost)}</strong>
      <span>{text}</span>
    </a>
  );
}

function PostCard({ kind, post, member, basePath, edit, threadTitle, systemPost = false, quotedPost, editImages, answer, reactions, imageUrls }: {
  kind: "thread" | "post";
  post: PostRow;
  systemPost?: boolean;
  member: Member;
  basePath: string;
  edit?: string;
  threadTitle?: string;
  quotedPost?: PostRow;
  editImages?: AttachedImage[];
  /** For replies: whether this is the answer, and whether the viewer may mark answers. */
  answer?: { threadId: number; isAnswer: boolean; canMark: boolean };
  reactions: ReactionSummary[];
  /** Signed links for every picture in the discussion, made in one request. */
  imageUrls: Map<string, string>;
}) {
  const key = `${kind}-${post.id}`;
  const mine = post.author_id === member.id;
  const canDelete = mine || member.role === "admin";
  const editing = mine && edit === key;
  return (
    <article className={`post card${answer?.isAnswer ? " post-answer" : ""}`} id={key}>
      <header className="spread small">
        <span className="post-author">
          <Avatar name={authorName(post, systemPost)} />
          <strong>{authorName(post, systemPost)}</strong>{" "}
          <span className="muted">
            · <time dateTime={post.created_at}>{formatRelative(post.created_at)}</time>
            {post.edited_at ? " (edited)" : ""}
          </span>
          {answer?.isAnswer ? <span className="answer-tag"> · ✓ Answer</span> : null}
        </span>
        {!editing ? (
          <span className="row">
            {kind === "post" ? <Link href={`${basePath}?reply=${post.id}#reply-form`} aria-label={`Reply to ${authorName(post)}`}>Reply</Link> : null}
            {answer?.canMark ? (
              <form action={setAnswer}>
                <input type="hidden" name="thread_id" value={answer.threadId} />
                <input type="hidden" name="post_id" value={answer.isAnswer ? "" : post.id} />
                <input type="hidden" name="return_to" value={basePath} />
                <SubmitButton className="link-button">{answer.isAnswer ? "Unmark answer" : "Mark as answer"}</SubmitButton>
              </form>
            ) : null}
            {mine ? <Link href={`${basePath}?edit=${key}#${key}`}>Edit</Link> : null}
            {canDelete ? (
              <form action={deletePost}>
                <input type="hidden" name="kind" value={kind} />
                <input type="hidden" name="id" value={post.id} />
                <input type="hidden" name="return_to" value={basePath} />
                <ConfirmButton
                  title={kind === "thread" ? "Delete this discussion?" : "Delete this reply?"}
                  message={kind === "thread"
                    ? "All its replies and pictures will be deleted too. This can't be undone."
                    : "Its pictures will be deleted too. This can't be undone."}
                >
                  Delete
                </ConfirmButton>
              </form>
            ) : null}
          </span>
        ) : null}
      </header>
      {editing ? (
        <EditPostForm kind={kind} id={post.id} title={threadTitle} body={post.body_md} images={editImages ?? []} returnTo={basePath} />
      ) : (
        <>
          <QuoteBox post={post} quotedPost={quotedPost} />
          {post.body_md.trim() ? <Markdown md={post.body_md} /> : null}
          <PostImages paths={post.images} urls={imageUrls} />
          <ReactionBar target={kind} id={post.id} summary={reactions} path={basePath} />
        </>
      )}
    </article>
  );
}

/** A discussion: opening post, replies oldest first, and a reply box. Reused inside class guides. */
export async function ThreadView({ threadId, member, showTitle = true, basePath, edit, reply }: {
  threadId: number;
  member: Member;
  showTitle?: boolean;
  basePath?: string;
  edit?: string;
  /** The id of the reply being quoted (from ?reply=…). */
  reply?: string;
}) {
  const supabase = await createClient();
  // Everything that only needs the discussion's id is asked for at once.
  const [{ data: thread }, { data: posts }, { data: lastRead }, { data: me }, { data: threadReactions }, { data: people }] = await Promise.all([
    supabase
      .from("threads")
      .select("id, title, body_md, images, author_id, created_at, edited_at, pinned, is_class_thread, class_id, answer_post_id, author:profiles!threads_author_id_fkey(full_name), class:classes(number, title)")
      .eq("id", threadId)
      .maybeSingle<ThreadRow>(),
    supabase
      .from("posts")
      .select("id, author_id, body_md, images, created_at, edited_at, reply_to, quoted, author:profiles(full_name)")
      .eq("thread_id", threadId)
      .order("created_at", { ascending: true })
      .returns<PostRow[]>(),
    // Where "new since your last visit" starts, read before this visit is recorded.
    supabase.from("thread_reads").select("last_read_at").eq("thread_id", threadId).eq("user_id", member.id).maybeSingle(),
    createAdminClient().from("profiles").select("reads_since").eq("id", member.id).maybeSingle(),
    supabase.from("reactions").select("emoji, user_id, who:profiles(full_name)").eq("thread_id", threadId),
    supabase.from("profiles").select("full_name").eq("status", "active").neq("id", member.id).order("full_name").limit(500),
  ]);
  if (!thread) notFound();

  const path = basePath ?? `/discussions/${threadId}`;
  const replies = posts ?? [];
  const since = Math.max(Date.parse(lastRead?.last_read_at ?? "") || 0, Date.parse(me?.reads_since ?? "") || 0);
  const firstNew = replies.find((p) => Date.parse(p.created_at) > since && p.author_id !== member.id);
  const canMark = thread.author_id === member.id || member.role === "admin";

  // Then, together: record this visit, the replies' reactions, and links for every picture in one request.
  const replyIds = replies.map((p) => p.id);
  const [, , { data: postReactions }, imageUrls] = await Promise.all([
    supabase.rpc("mark_thread_read", { p_thread: threadId }),
    supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("thread_id", threadId).eq("user_id", member.id).is("read_at", null),
    replyIds.length
      ? supabase.from("reactions").select("emoji, user_id, post_id, who:profiles(full_name)").in("post_id", replyIds)
      : Promise.resolve({ data: [] as Array<{ emoji: string; user_id: string; post_id: number; who: { full_name: string } | null }> }),
    signedImageUrls([thread.images ?? [], ...replies.map((p) => p.images ?? [])].flat()),
  ]);
  type R = { emoji: string; user_id: string; who: unknown };
  const summarise = (rows: R[]): ReactionSummary[] =>
    REACTIONS.flatMap((emoji) => {
      const these = rows.filter((r) => r.emoji === emoji);
      if (!these.length) return [];
      const names = these.map((r) => (r.who as { full_name: string } | null)?.full_name ?? "Former member");
      return [{ emoji, count: these.length, mine: these.some((r) => r.user_id === member.id), names }];
    });
  const reactionsFor = (postId: number) => summarise(((postReactions ?? []) as Array<R & { post_id: number }>).filter((r) => r.post_id === postId));
  const mentionNames = (people ?? []).map((p) => p.full_name as string);
  const answered = thread.answer_post_id ? replies.find((p) => p.id === thread.answer_post_id) : undefined;
  const byId = new Map(replies.map((p) => [p.id, p]));
  const quoting = reply ? byId.get(Number(reply)) : undefined;
  // The post being edited needs links for its existing pictures.
  const editing = [thread as PostRow, ...replies].find((p) => edit === `${p === (thread as PostRow) ? "thread" : "post"}-${p.id}` && p.author_id === member.id);
  const editImages: AttachedImage[] = (editing?.images ?? []).flatMap((p) => (imageUrls.get(p) ? [{ path: p, url: imageUrls.get(p)! }] : []));
  return (
    <div className="stack thread">
      {showTitle ? (
        <div className="stack" style={{ gap: "0.5rem" }}>
          <div className="row">
            {thread.pinned ? <span className="badge badge-due">Pinned</span> : null}
            {thread.class ? <Link className="badge" href={`/classes/${thread.class.number}`}>Class {thread.class.number}</Link> : null}
          </div>
          <h1>{thread.title}</h1>
          {member.role === "admin" ? (
            <form action={setPinned}>
              <input type="hidden" name="thread_id" value={thread.id} />
              <input type="hidden" name="pinned" value={thread.pinned ? "false" : "true"} />
              <SubmitButton className="btn-quiet">{thread.pinned ? "Unpin" : "Pin to top"}</SubmitButton>
            </form>
          ) : null}
        </div>
      ) : null}
      <PostCard kind="thread" post={thread} member={member} basePath={path} edit={edit} threadTitle={thread.title} systemPost={thread.is_class_thread} editImages={editImages} reactions={summarise((threadReactions ?? []) as R[])} imageUrls={imageUrls} />
      {answered ? (
        <a className="answer-box" href={`#post-${answered.id}`}>
          <strong>✓ Answered by {authorName(answered)}</strong>
          <span className="small">{excerpt(answered.body_md, 140) || "📷 Picture"}</span>
        </a>
      ) : null}
      <h2 className="small muted" style={{ fontFamily: "var(--sans)", fontWeight: 600 }}>
        {replies.length === 0 ? "No replies yet" : `${replies.length} ${replies.length === 1 ? "reply" : "replies"}`}
      </h2>
      {replies.map((p) => (
        <div key={p.id} className="stack" style={{ gap: "inherit" }}>
          {p === firstNew ? <p className="new-since" id="new">New since your last visit</p> : null}
          <PostCard
            kind="post"
            post={p}
            member={member}
            basePath={path}
            edit={edit}
            quotedPost={p.reply_to ? byId.get(p.reply_to) : undefined}
            editImages={editImages}
            answer={{ threadId: thread.id, isAnswer: p.id === thread.answer_post_id, canMark }}
            reactions={reactionsFor(p.id)}
            imageUrls={imageUrls}
          />
        </div>
      ))}
      {/* Keyed by the number of replies, so the box starts empty again after a reply is posted (but
          not by the reply being quoted: choosing one keeps the text and pictures already added). */}
      <ReplyForm
        key={replies.length}
        threadId={thread.id}
        memberId={member.id}
        returnTo={path}
        mentionNames={mentionNames}
        replyTo={quoting ? { id: quoting.id, author: authorName(quoting), excerpt: excerpt(quoting.body_md, 80) || "📷 Picture" } : null}
      />
    </div>
  );
}
