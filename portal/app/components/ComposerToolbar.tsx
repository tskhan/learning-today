"use client";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Editor } from "@tiptap/react";
import { useModal } from "./Modal";

/**
 * The formatting buttons above a message box. It's one stop for Tab; ← → (and Home, End) move between
 * the buttons, as in other toolbars.
 */
export function Toolbar({ editor, headings }: { editor: Editor | null; headings: boolean }) {
  const bar = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  let index = 0;
  const button = (label: string, text: ReactNode, active: boolean, run: () => void) => {
    const mine = index++;
    return (
      <button
        type="button"
        className={`tool${active ? " on" : ""}`}
        aria-label={label}
        aria-pressed={active}
        title={label}
        disabled={!editor}
        tabIndex={mine === current ? 0 : -1}
        onFocus={() => setCurrent(mine)}
        onMouseDown={(e) => e.preventDefault()}
        onClick={run}
      >
        {text}
      </button>
    );
  };
  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(bar.current?.querySelectorAll<HTMLButtonElement>(":scope > button.tool") ?? []);
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    const to =
      e.key === "ArrowRight" ? (at + 1) % buttons.length
      : e.key === "ArrowLeft" ? (at - 1 + buttons.length) % buttons.length
      : e.key === "Home" ? 0
      : e.key === "End" ? buttons.length - 1
      : -1;
    if (to < 0) return;
    e.preventDefault();
    buttons[to].focus();
  };
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkValue, setLinkValue] = useState("");
  const chain = () => editor!.chain().focus();
  const is = (name: string, attrs?: Record<string, unknown>) => Boolean(editor?.isActive(name, attrs));
  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting" ref={bar} onKeyDown={move}>
      {button("Bold", <b>B</b>, is("bold"), () => chain().toggleBold().run())}
      {button("Italic", <i>I</i>, is("italic"), () => chain().toggleItalic().run())}
      {button("Underline", <u>U</u>, is("underline"), () => chain().toggleUnderline().run())}
      {button("Strikethrough", <s>S</s>, is("strike"), () => chain().toggleStrike().run())}
      <span className="sep" aria-hidden="true" />
      {headings ? button("Heading", "H", is("heading", { level: 2 }), () => chain().toggleHeading({ level: 2 }).run()) : null}
      {button("Bulleted list", "•", is("bulletList"), () => chain().toggleBulletList().run())}
      {button("Numbered list", "1.", is("orderedList"), () => chain().toggleOrderedList().run())}
      {button("Quote", "❝", is("blockquote"), () => chain().toggleBlockquote().run())}
      {button("Code", "</>", is("code"), () => chain().toggleCode().run())}
      {button("Link", "🔗", is("link"), () => {
        setLinkValue((editor?.getAttributes("link").href as string | undefined) ?? "");
        setLinkOpen(true);
      })}
      <LinkDialog
        open={linkOpen}
        value={linkValue}
        hasLink={is("link")}
        onChange={setLinkValue}
        onCancel={() => setLinkOpen(false)}
        onRemove={() => {
          setLinkOpen(false);
          chain().extendMarkRange("link").unsetLink().run();
        }}
        onSave={() => {
          setLinkOpen(false);
          const href = linkValue.trim();
          if (!href) {
            chain().extendMarkRange("link").unsetLink().run();
            return;
          }
          const url = /^(https?:\/\/|mailto:)/i.test(href) ? href : `https://${href}`;
          chain().extendMarkRange("link").setLink({ href: url }).run();
        }}
      />
    </div>
  );
}

/** The Link button's box: the address to link the selected text to. */
function LinkDialog({ open, value, hasLink, onChange, onCancel, onRemove, onSave }: {
  open: boolean;
  value: string;
  hasLink: boolean;
  onChange: (v: string) => void;
  onCancel: () => void;
  onRemove: () => void;
  onSave: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useModal(ref, open, onCancel);
  const titleId = useId();
  const inputId = useId();
  return (
    <dialog ref={ref} className="modal" aria-labelledby={titleId} {...({ closedby: "any" } as object)}>
      {open ? (
        <>
          <h2 id={titleId}>{hasLink ? "Edit link" : "Add a link"}</h2>
          <div className="form-row">
            <label htmlFor={inputId}>Link address</label>
            <input
              id={inputId}
              type="url"
              inputMode="url"
              placeholder="https://…"
              value={value}
              data-autofocus
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={(e) => {
                // This box sits inside the message form: Enter saves the link, not the message.
                if (e.key === "Enter") {
                  e.preventDefault();
                  onSave();
                }
              }}
            />
            <span className="hint">Select some text first to turn it into a link.</span>
          </div>
          <div className="modal-actions">
            {hasLink ? <button type="button" className="link-button danger" onClick={onRemove}>Remove link</button> : null}
            <button type="button" className="btn-quiet" onClick={onCancel}>Cancel</button>
            <button type="button" className="btn" onClick={onSave}>{hasLink ? "Save link" : "Add link"}</button>
          </div>
        </>
      ) : null}
    </dialog>
  );
}
