import type { Metadata } from "next";
import { positiveInt } from "@/lib/ids";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { homeworkState } from "@/lib/status";
import { formatDate, formatDateTime } from "@/lib/time";
import { Markdown } from "@/app/components/Markdown";
import { ThreadView } from "@/app/components/ThreadView";
import { PostImages } from "@/app/components/PostImages";
import { signedImageUrls } from "@/lib/images-server";
import { HomeworkControl, type MyStatus } from "@/app/components/HomeworkControl";
import { setReviewed } from "../actions";
import { SubmitButton } from "@/app/components/SubmitButton";

interface ClassRow {
  id: number;
  number: number;
  class_date: string;
  title: string;
  summary_md: string;
  summary_images: string[];
  status: "draft" | "published";
  class_materials: Array<{ id: number; label: string; url: string; position: number }>;
  homework: Array<{ id: number; title: string; instructions_md: string; images: string[]; deadline: string | null; handin_expected: boolean; position: number }>;
}

type StatusRow = { user_id: string; homework_id: number; handin_url: string | null; profile: { full_name: string } | null };

const STATE_LABEL = { done: "Done", due: "Due", overdue: "Overdue", catchup: "Catch-up (optional)" } as const;

export async function generateMetadata({ params }: { params: Promise<{ number: string }> }): Promise<Metadata> {
  const { number } = await params;
  return { title: `Class ${number}` };
}

export default async function ClassGuidePage({ params, searchParams }: {
  params: Promise<{ number: string }>;
  searchParams: Promise<{ edit?: string; reply?: string }>;
}) {
  const member = await requireMember();
  const { number } = await params;
  const { edit, reply } = await searchParams;
  const classNumber = positiveInt(number);
  if (!classNumber) notFound();

  const supabase = await createClient();
  const { data: cls } = await supabase
    .from("classes")
    .select("id, number, class_date, title, summary_md, summary_images, status, class_materials(id, label, url, position), homework(id, title, instructions_md, images, deadline, handin_expected, position)")
    .eq("number", classNumber)
    .maybeSingle<ClassRow>();
  if (!cls) notFound();

  const materials = [...cls.class_materials].sort((a, b) => a.position - b.position || a.id - b.id);
  const homework = [...cls.homework].sort((a, b) => a.position - b.position || a.id - b.id);
  const homeworkIds = homework.map((h) => h.id);

  const [reviewRes, statusRes, threadRes, notesRes, imageUrls] = await Promise.all([
    supabase.from("class_reviews").select("class_id").eq("user_id", member.id).eq("class_id", cls.id).maybeSingle(),
    homeworkIds.length
      ? supabase
          .from("homework_status")
          .select("user_id, homework_id, handin_url, profile:profiles(full_name)")
          .in("homework_id", homeworkIds)
          .order("done_at", { ascending: true })
          .returns<StatusRow[]>()
      : Promise.resolve({ data: [] as StatusRow[] }),
    supabase.from("threads").select("id").eq("class_id", cls.id).eq("is_class_thread", true).maybeSingle(),
    // Notes are private to their author, so only this member's own notes are read (on the server).
    homeworkIds.length
      ? createAdminClient().from("homework_status").select("homework_id, note").eq("user_id", member.id).in("homework_id", homeworkIds)
      : Promise.resolve({ data: [] as Array<{ homework_id: number; note: string | null }> }),
    // Links for the guide's and the homework's pictures, in one request.
    signedImageUrls([cls.summary_images ?? [], ...homework.map((h) => h.images ?? [])].flat()),
  ]);

  const reviewed = Boolean(reviewRes.data);
  const statuses = statusRes.data ?? [];
  const mine = new Map<number, MyStatus>();
  const myNotes = new Map((notesRes.data ?? []).map((n) => [n.homework_id, n.note]));
  for (const s of statuses) if (s.user_id === member.id) mine.set(s.homework_id, { handinUrl: s.handin_url, note: myNotes.get(s.homework_id) ?? null });
  const path = `/classes/${cls.number}`;
  const handinHomework = homework.filter((h) => h.handin_expected);
  const now = new Date();

  return (
    <div className="stack">
      <p className="small"><Link href="/classes">← All classes</Link></p>

      <header className="class-head">
        <p className="kicker">Class {cls.number} · {formatDate(cls.class_date)}</p>
        <h1>{cls.title}</h1>
        <div className="row">
          {cls.status === "draft" ? <span className="badge">Draft: only admins can see this</span> : null}
          {reviewed ? <span className="badge badge-done">Reviewed</span> : <span className="badge">Not reviewed</span>}
        </div>
      </header>

      <div className="split split-guide">
        <div className="stack">
          <section className="card">
            <h2>What was discussed</h2>
            {cls.summary_md.trim() ? <Markdown md={cls.summary_md} /> : cls.summary_images.length ? null : <p className="muted">No summary yet.</p>}
            <PostImages paths={cls.summary_images} urls={imageUrls} />
          </section>

          {materials.length > 0 ? (
            <section className="card">
              <h2>Material</h2>
              <ul className="materials">
                {materials.map((m) => (
                  <li key={m.id}><a href={m.url} target="_blank" rel="noopener">{m.label}</a></li>
                ))}
              </ul>
            </section>
          ) : null}

          <section>
            <h2>Homework</h2>
            {homework.length === 0 ? (
              <p className="muted">No homework for this class.</p>
            ) : (
              <div className="stack">
                {homework.map((h) => {
                  const state = homeworkState(h, mine.has(h.id), member.joinedAt, now);
                  return (
                    <article key={h.id} id={`hw-${h.id}`} className="card hw-item">
                      <h3>{h.title}</h3>
                      <p className="row small" style={{ marginBlockEnd: "0.5rem" }}>
                        <span className={`badge badge-${state}`}>{STATE_LABEL[state]}</span>
                        <span className="muted">{h.deadline ? `Deadline: ${formatDateTime(h.deadline)}` : "No deadline"}</span>
                      </p>
                      {h.instructions_md.trim() ? <Markdown md={h.instructions_md} /> : null}
                      <PostImages paths={h.images} urls={imageUrls} />
                      <HomeworkControl
                        homeworkId={h.id}
                        handinExpected={h.handin_expected}
                        status={mine.get(h.id) ?? null}
                        editing={edit === `hw-${h.id}`}
                        returnTo={path}
                      />
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="card" id="checklist">
            <h2>Your checklist</h2>
            <form action={setReviewed} className="row">
              <input type="hidden" name="class_id" value={cls.id} />
              <input type="hidden" name="return_to" value={path} />
              <input type="hidden" name="reviewed" value={reviewed ? "false" : "true"} />
              {reviewed ? (
                <>
                  <span className="badge badge-done">You&apos;ve reviewed this class</span>
                  <SubmitButton className="link-button">Undo review</SubmitButton>
                </>
              ) : (
                <SubmitButton pendingText="Saving…">I&apos;ve reviewed this class</SubmitButton>
              )}
            </form>
          </section>

          {handinHomework.length > 0 ? (
            <section className="classmates-work">
              <h2>Classmates&apos; work</h2>
              <div className="stack">
                {handinHomework.map((h) => {
                  const handins = statuses.filter((s) => s.homework_id === h.id && s.handin_url);
                  return (
                    <div key={h.id} className="card">
                      <h3>{h.title}</h3>
                      {handins.length === 0 ? (
                        <p className="muted">No hand-ins yet.</p>
                      ) : (
                        <ul>
                          {handins.map((s) => (
                            <li key={s.user_id}>
                              {s.profile?.full_name ?? "Former member"}:{" "}
                              <a href={s.handin_url!} target="_blank" rel="noopener nofollow">{s.handin_url}</a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}
        </div>
        <aside className="stack">
          {threadRes.data ? (
            <section className="class-questions">
              <div className="spread">
                <h2>Questions about this class</h2>
                <Link className="small" href={`/discussions/${threadRes.data.id}`}>Open full discussion</Link>
              </div>
              <ThreadView threadId={threadRes.data.id} member={member} showTitle={false} basePath={path} edit={edit} reply={reply} />
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
