"use client";
import { useState, useTransition } from "react";
import { toggleReaction } from "@/app/(member)/discussions/actions";
import { REACTIONS } from "@/lib/reactions";

export interface ReactionSummary { emoji: string; count: number; mine: boolean; names: string[] }

/** The reactions on a message: one button per emoji used (press to add or take back yours), and a picker. */
export function ReactionBar({ target, id, summary, path }: { target: "thread" | "post"; id: number; summary: ReactionSummary[]; path: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const toggle = (emoji: string) => {
    setOpen(false);
    start(() => toggleReaction(target, id, emoji, path));
  };
  return (
    <div className="reactions" aria-busy={pending || undefined}>
      {summary.map((r) => (
        <button
          key={r.emoji}
          type="button"
          className={`reaction${r.mine ? " mine" : ""}`}
          aria-pressed={r.mine}
          title={r.names.join(", ")}
          onClick={() => toggle(r.emoji)}
          disabled={pending}
        >
          {r.emoji} {r.count}
        </button>
      ))}
      <button type="button" className="reaction add" aria-expanded={open} aria-label="Add a reaction" onClick={() => setOpen((o) => !o)}>
        ☺+
      </button>
      {open ? (
        <span className="reaction-picker" role="group" aria-label="Reactions">
          {REACTIONS.map((e) => (
            <button key={e} type="button" className="reaction" aria-label={`React with ${e}`} onClick={() => toggle(e)} disabled={pending}>
              {e}
            </button>
          ))}
        </span>
      ) : null}
    </div>
  );
}
