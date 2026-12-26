"use client";
import { useKeptActionState } from "@/app/components/useKeptActionState";
import { createThread } from "../actions";
import { FormMessage } from "@/app/components/FormMessage";
import { SubmitButton } from "@/app/components/SubmitButton";
import { Composer } from "@/app/components/Composer";
import { keptImages } from "@/app/components/keptImages";
import { TOPICS, type Topic } from "@/lib/reactions";

export function NewThreadForm({ classes, defaultClassId, defaultTopic, mentionNames, memberId }: { classes: Array<{ id: number; number: number; title: string }>; defaultClassId?: number; defaultTopic?: Topic; mentionNames?: string[]; memberId: string }) {
  const [state, action] = useKeptActionState(createThread, ["title", "body", "images", "class_id", "topic"]);
  const v = state?.values ?? {};
  return (
    <form action={action}>
      <FormMessage state={state} />
      <div className="form-row">
        <label htmlFor="title">Title</label>
        <input id="title" name="title" type="text" maxLength={150} defaultValue={v.title ?? ""} required />
      </div>
      <Composer
        id="body"
        label="Message"
        name="body"
        imagesName="images"
        initialMarkdown={v.body ?? ""}
        initialImages={keptImages(v.images)}
        placeholder="What would you like to ask or share? (type @ to mention a classmate)"
        minHeight="10rem"
        mentionNames={mentionNames}
        draftKey="new-discussion"
        draftOwner={memberId}
      />
      <div className="form-row">
        <label htmlFor="topic">Topic</label>
        <select key={`topic-${v.topic ?? ""}`} id="topic" name="topic" defaultValue={v.topic ?? defaultTopic ?? "General"}>
          {TOPICS.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>
      <div className="form-row">
        <label htmlFor="class_id">About a class (optional)</label>
        <select key={`class-${v.class_id ?? ""}`} id="class_id" name="class_id" defaultValue={v.class_id ?? defaultClassId ?? ""}>
          <option value="">General</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>Class {c.number}: {c.title}</option>
          ))}
        </select>
      </div>
      <SubmitButton pendingText="Posting…">Post discussion</SubmitButton>
    </form>
  );
}
