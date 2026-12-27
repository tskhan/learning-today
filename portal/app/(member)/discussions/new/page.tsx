import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TOPICS } from "@/lib/reactions";
import { NewThreadForm } from "./NewThreadForm";

export const metadata: Metadata = { title: "New discussion" };

export default async function NewThreadPage({ searchParams }: { searchParams: Promise<{ class?: string; topic?: string }> }) {
  const member = await requireMember();
  const { class: classParam, topic } = await searchParams;
  const supabase = await createClient();
  const [{ data }, { data: people }] = await Promise.all([
    supabase.from("classes").select("id, number, title").eq("status", "published").order("number", { ascending: false }),
    supabase.from("profiles").select("full_name").eq("status", "active").neq("id", member.id).order("full_name").limit(500),
  ]);
  const classes = data ?? [];
  const defaultClassId = classes.find((c) => String(c.number) === classParam)?.id;
  return (
    <div className="stack narrow">
      <p className="small"><Link href="/discussions">← All discussions</Link></p>
      <h1>New discussion</h1>
      <NewThreadForm memberId={member.id} classes={classes} defaultClassId={defaultClassId} defaultTopic={TOPICS.find((t) => t === topic)} mentionNames={(people ?? []).map((p) => p.full_name as string)} />
    </div>
  );
}
