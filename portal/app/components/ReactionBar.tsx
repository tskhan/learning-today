"use client";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { toggleReaction } from "@/app/(member)/discussions/actions";
import { REACTIONS } from "@/lib/reactions";

export interface ReactionSummary { emoji: string; count: number; mine: boolean; names: string[] }

/** The summary with the viewer's own reaction to `emoji` added or taken back, in the usual emoji order. */
function toggled(summary: ReactionSummary[], emoji: string): ReactionSummary[] {
  const found = summary.find((r) => r.emoji === emoji);
  const next = found
    ? summary.map((r) => (r.emoji === emoji ? { ...r, mine: !r.mine, count: r.count + (r.mine ? -1 : 1) } : r))
    : [...summary, { emoji, count: 1, mine: true, names: [] }];
  return next
    .filter((r) => r.count > 0)
    .sort((a, b) => REACTIONS.indexOf(a.emoji as (typeof REACTIONS)[number]) - REACTIONS.indexOf(b.emoji as (typeof REACTIONS)[number]));
}

/** The reactions on a message: one button per emoji used (press to add or take back yours), and a picker. */
export function ReactionBar({ target, id, summary, path }: { target: "thread" | "post"; id: number; summary: ReactionSummary[]; path: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  // Shows the change straight away; the page's real numbers replace it once the server answers.
  const [shown, toggleShown] = useOptimistic(summary, toggled);
  const addButton = useRef<HTMLButtonElement>(null);
  const toggle = (emoji: string) => {
    setOpen(false);
    start(async () => {
      toggleShown(emoji);
      await toggleReaction(target, id, emoji, path);
    });
  };
  // Escape closes the picker and puts the focus back on its button; a click elsewhere closes it too.
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const keys = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      addButton.current?.focus();
    };
    const outside = (e: PointerEvent) => {
      if (!bar.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", keys);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", keys);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open]);
  return (
    <div className="reactions" ref={bar} aria-busy={pending || undefined}>
      {shown.map((r) => (
        <button
          key={r.emoji}
          type="button"
          className={`reaction${r.mine ? " mine" : ""}`}
          aria-pressed={r.mine}
          title={r.names.join(", ") || undefined}
          onClick={() => toggle(r.emoji)}
          disabled={pending}
        >
          {r.emoji} {r.count}
        </button>
      ))}
      <button ref={addButton} type="button" className="reaction add" aria-expanded={open} aria-label="Add a reaction" onClick={() => setOpen((o) => !o)}>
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
