"use client";
import { lazy, Suspense } from "react";
import type { ComposerProps } from "./ComposerEditor";

// The editor (Tiptap) is the largest piece of code on these pages, so it's in its own file that loads separately.
const ComposerEditor = lazy(() => import("./ComposerEditor").then((m) => ({ default: m.ComposerEditor })));

/** Stands in while the editor's code loads: the same label and an empty box of the same height. */
function ComposerLoading({ label, minHeight = "7rem" }: Pick<ComposerProps, "label" | "minHeight">) {
  return (
    <div className="form-row composer" aria-busy="true">
      <span className="label">{label}</span>
      <div className="composer-box">
        <div className="toolbar" aria-hidden="true" style={{ minBlockSize: "calc(36px + 0.5rem)" }} />
        <div className="rich-content prose" style={{ minHeight }} aria-hidden="true" />
      </div>
    </div>
  );
}

/**
 * A message box: formatting as you type (bold, italic, underline, lists, links…) and up to four
 * pictures, pasted, dropped or picked. See ComposerEditor for how the text and pictures are sent.
 */
export function Composer(props: ComposerProps) {
  return (
    <Suspense fallback={<ComposerLoading label={props.label} minHeight={props.minHeight} />}>
      <ComposerEditor {...props} />
    </Suspense>
  );
}
