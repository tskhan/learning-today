import type { Metadata } from "next";
import { positiveInt } from "@/lib/ids";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { ThreadView } from "@/app/components/ThreadView";

export const metadata: Metadata = { title: "Discussion" };

export default async function ThreadPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string; reply?: string }>;
}) {
  const member = await requireMember();
  const { id } = await params;
  const { edit, reply } = await searchParams;
  const threadId = positiveInt(id);
  if (!threadId) notFound();
  return (
    <div className="stack narrow">
      <p className="small"><Link href="/discussions">← All discussions</Link></p>
      <ThreadView threadId={threadId} member={member} edit={edit} reply={reply} />
    </div>
  );
}
