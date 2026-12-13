"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { Placeholder } from "@tiptap/extension-placeholder";
import { discardImage, uploadImage } from "@/app/actions/images";
import { MAX_IMAGES, type AttachedImage } from "@/lib/images";
import { shrinkImage } from "@/lib/shrink-image";
import { Toolbar } from "./ComposerToolbar";
import { readDraft, removeLegacyDrafts, writeDraft } from "@/lib/drafts";
import { matchNames, mentionQuery } from "@/lib/mentions";

export interface ComposerProps {
  id: string;
  label: string;
  name: string;
  /** Leave out to turn pictures off. */
  imagesName?: string;
  initialMarkdown?: string;
  initialImages?: AttachedImage[];
  headings?: boolean;
  placeholder?: string;
  hint?: string;
  minHeight?: string;
  /** Classmates' names to suggest after typing @ (leave out to turn mentions off). */
  mentionNames?: string[];
  /** Keeps unsent text on this device under this key (leave out for no draft)… */
  draftKey?: string;
  /** …for this member only (their id), so people sharing a computer don't see each other's drafts. */
  draftOwner?: string;
}

/**
 * A message box: formatting as you type (bold, italic, underline, lists, links…) and up to four
 * pictures, pasted, dropped or picked. The text is saved as Markdown in a hidden field (`name`),
 * the pictures as a JSON list in another (`imagesName`); the server checks and cleans both.
 */
export function ComposerEditor({
  id,
  label,
  name,
  imagesName,
  initialMarkdown = "",
  initialImages = [],
  headings = false,
  placeholder,
  hint,
  minHeight = "7rem",
  mentionNames,
  draftKey: key,
  draftOwner,
}: ComposerProps) {
  // Drafts are kept only when we know whose they are.
  const draft = key && draftOwner ? { owner: draftOwner, key } : null;
  const draftRef = useRef(draft);
  const listId = useId();
  const optionId = (i: number) => `${listId}-option-${i}`;
  const [mention, setMention] = useState<{ query: string; from: number; active: number } | null>(null);
  const mentionRef = useRef(mention);
  const namesRef = useRef(mentionNames ?? []);
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Text typed but not yet saved as a draft (saving waits for a pause in typing).
  const unsaved = useRef<string | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const [restored, setRestored] = useState(false);
  const labelId = `${id}-label`;
  const [markdown, setMarkdown] = useState(initialMarkdown);
  const [images, setImages] = useState<AttachedImage[]>(initialImages);
  const [uploading, setUploading] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  // Pictures uploaded in this box and not yet sent: removing one deletes its file straight away.
  const fresh = useRef(new Set<string>());
  const fileInput = useRef<HTMLInputElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  // Latest values for the paste/drop handlers and the submit guard, which outlive a render.
  const imagesRef = useRef(images);
  const uploadingRef = useRef(uploading);

  async function addFiles(files: File[]) {
    setProblem(null);
    const pictures = files.filter((f) => f.type.startsWith("image/"));
    if (pictures.length === 0) return;
    const room = MAX_IMAGES - imagesRef.current.length - uploadingRef.current;
    if (room <= 0) {
      setProblem(`You can add up to ${MAX_IMAGES} pictures.`);
      return;
    }
    const batch = pictures.slice(0, room);
    if (pictures.length > room) setProblem(`Only ${MAX_IMAGES} pictures fit, so ${pictures.length - room} ${pictures.length - room === 1 ? "was" : "were"} left out.`);
    setUploading((n) => n + batch.length);
    for (const file of batch) {
      try {
        let small: File;
        try {
          small = await shrinkImage(file);
        } catch {
          setProblem("That picture type can't be used here. Try a screenshot, a JPG or a PNG.");
          continue;
        }
        const fd = new FormData();
        fd.set("file", small);
        const result = await uploadImage(fd);
        if ("error" in result) {
          setProblem(result.error);
          continue;
        }
        fresh.current.add(result.path);
        setImages((list) => [...list, result]);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }
  const addFilesRef = useRef(addFiles);
  useLayoutEffect(() => {
    imagesRef.current = images;
    uploadingRef.current = uploading;
    addFilesRef.current = addFiles;
    mentionRef.current = mention;
    namesRef.current = mentionNames ?? [];
    draftRef.current = draft;
  });

  /** Opens, updates or closes the @mention suggestions for the text before the cursor. */
  function checkMention(e: Editor) {
    if (!namesRef.current.length) return;
    const { from, empty } = e.state.selection;
    const q = empty ? mentionQuery(e.state.doc.textBetween(Math.max(0, from - 60), from, "\n", "\n")) : null;
    if (q === null || matchNames(q, namesRef.current).length === 0) setMention(null);
    else setMention((m) => ({ query: q, from, active: m && m.query === q ? m.active : 0 }));
  }
  function chooseMention(name: string) {
    const m = mentionRef.current;
    const ed = editorRef.current;
    if (!ed || !m) return;
    ed.chain().focus().insertContentAt({ from: m.from - m.query.length - 1, to: m.from }, `@${name} `).run();
    setMention(null);
  }
  const chooseRef = useRef(chooseMention);
  useLayoutEffect(() => {
    chooseRef.current = chooseMention;
  });

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({
        heading: headings ? { levels: [2, 3] } : false,
        horizontalRule: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: "https", protocols: ["http", "https", "mailto"] },
      }),
      Markdown,
      Placeholder.configure({ placeholder: placeholder ?? "" }),
    ],
    content: initialMarkdown,
    contentType: "markdown",
    editorProps: {
      attributes: {
        id,
        class: "rich-content prose",
        role: "textbox",
        "aria-multiline": "true",
        "aria-autocomplete": mentionNames ? "list" : "none",
        "aria-labelledby": labelId,
        style: `min-height: ${minHeight}`,
      },
      handleKeyDown: (_view, event) => {
        const m = mentionRef.current;
        if (!m) return false;
        const options = matchNames(m.query, namesRef.current);
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          const step = event.key === "ArrowDown" ? 1 : -1;
          setMention({ ...m, active: (m.active + step + options.length) % options.length });
          return true;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          chooseRef.current(options[m.active] ?? options[0]);
          return true;
        }
        if (event.key === "Escape") {
          setMention(null);
          return true;
        }
        return false;
      },
      handlePaste: (_view, event) => {
        if (!imagesName) return false;
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
        if (files.length === 0) return false;
        void addFilesRef.current(files);
        return true;
      },
      handleDrop: (_view, event) => {
        if (!imagesName) return false;
        const files = Array.from((event as DragEvent).dataTransfer?.files ?? []).filter((f) => f.type.startsWith("image/"));
        if (files.length === 0) return false;
        event.preventDefault();
        void addFilesRef.current(files);
        return true;
      },
    },
    onCreate: ({ editor: e }) => {
      // Bring back a draft left on this device, unless the form already has text (e.g. after an error).
      const d = draftRef.current;
      if (!d || initialMarkdown) return;
      const saved = readDraft(d.owner, d.key);
      if (!saved) return;
      e.commands.setContent(saved, { contentType: "markdown" });
      setMarkdown(e.isEmpty ? "" : e.getMarkdown());
      setRestored(true);
    },
    onUpdate: ({ editor: e }) => {
      const md = e.isEmpty ? "" : e.getMarkdown();
      setMarkdown(md);
      checkMention(e);
      const d = draftRef.current;
      if (d) {
        if (draftTimer.current) clearTimeout(draftTimer.current);
        unsaved.current = md;
        draftTimer.current = setTimeout(() => {
          draftTimer.current = null;
          unsaved.current = null;
          writeDraft(d.owner, d.key, md);
        }, 400);
      }
    },
    onSelectionUpdate: ({ editor: e }) => checkMention(e),
    onBlur: () => setTimeout(() => setMention(null), 150),
  });

  useLayoutEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  // Drafts saved before they were kept per member are removed once.
  useEffect(() => {
    removeLegacyDrafts();
  }, []);

  // Leaving the page while a save is waiting saves straight away instead of losing the last words.
  const draftOwnerKey = draft ? `${draft.owner}\n${draft.key}` : "";
  useEffect(() => {
    return () => {
      if (draftTimer.current) clearTimeout(draftTimer.current);
      draftTimer.current = null;
      const d = draftRef.current;
      if (d && unsaved.current !== null) writeDraft(d.owner, d.key, unsaved.current);
      unsaved.current = null;
    };
  }, [draftOwnerKey]);

  // The suggestions list belongs to the message box: screen readers hear which name is picked.
  useEffect(() => {
    const dom = editor?.view.dom;
    if (!dom) return;
    if (mention) {
      dom.setAttribute("aria-controls", listId);
      dom.setAttribute("aria-activedescendant", optionId(mention.active));
    } else {
      dom.removeAttribute("aria-controls");
      dom.removeAttribute("aria-activedescendant");
    }
  });

  // Don't let the form send while pictures are still uploading (they'd be missing from the message).
  useEffect(() => {
    const form = wrapper.current?.closest("form");
    if (!form) return;
    const stop = (e: Event) => {
      if (uploadingRef.current > 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setProblem("Wait a moment: the pictures are still uploading.");
      }
    };
    // Sending clears the draft (an error puts the text back from the form, and it's saved again on typing).
    const sent = (e: Event) => {
      const d = draftRef.current;
      if (e.defaultPrevented || !d) return;
      if (draftTimer.current) clearTimeout(draftTimer.current);
      draftTimer.current = null;
      unsaved.current = null;
      writeDraft(d.owner, d.key, "");
    };
    form.addEventListener("submit", stop, { capture: true });
    form.addEventListener("submit", sent);
    return () => {
      form.removeEventListener("submit", stop, { capture: true });
      form.removeEventListener("submit", sent);
    };
  }, []);

  function removeImage(path: string) {
    setImages((list) => list.filter((img) => img.path !== path));
    if (fresh.current.has(path)) {
      fresh.current.delete(path);
      void discardImage(path);
    }
  }

  return (
    <div className="form-row composer" ref={wrapper}>
      <label id={labelId} onClick={() => editor?.commands.focus()}>{label}</label>
      <div className="composer-box">
        <Toolbar editor={editor} headings={headings} />
        <EditorContent editor={editor} />
        {!editor ? <div className="rich-content prose" style={{ minHeight }} aria-hidden="true" /> : null}
      </div>
      {mention ? (
        <ul className="mention-list" role="listbox" id={listId} aria-label="Classmates">
          {matchNames(mention.query, mentionNames ?? []).map((name, i) => (
            <li
              key={name}
              id={optionId(i)}
              role="option"
              aria-selected={i === mention.active}
              onMouseDown={(e) => {
                e.preventDefault();
                chooseMention(name);
              }}
            >
              @{name}
            </li>
          ))}
        </ul>
      ) : null}
      {restored ? (
        <p className="hint draft-note">
          Draft restored.{" "}
          <button
            type="button"
            className="link-button"
            onClick={() => {
              editor?.commands.clearContent(true);
              if (draftTimer.current) clearTimeout(draftTimer.current);
              draftTimer.current = null;
              unsaved.current = null;
              if (draft) writeDraft(draft.owner, draft.key, "");
              setRestored(false);
            }}
          >
            Discard draft
          </button>
        </p>
      ) : null}
      <input type="hidden" name={name} value={markdown} />
      {imagesName ? (
        <>
          <input type="hidden" name={imagesName} value={JSON.stringify(images)} />
          {images.length > 0 || uploading > 0 ? (
            <ul className="attachments" aria-label="Pictures">
              {images.map((img, i) => (
                <li key={img.path}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link */}
                  <img src={img.url} alt={`Picture ${i + 1}`} />
                  <button type="button" className="remove" aria-label={`Remove picture ${i + 1}`} onClick={() => removeImage(img.path)}>×</button>
                </li>
              ))}
              {Array.from({ length: uploading }, (_, i) => (
                <li key={`up-${i}`} className="uploading" aria-label="Uploading picture"><span>Uploading…</span></li>
              ))}
            </ul>
          ) : null}
          <div className="row composer-actions">
            <button
              type="button"
              className="link-button"
              disabled={images.length + uploading >= MAX_IMAGES}
              onClick={() => fileInput.current?.click()}
            >
              📎 Add pictures
            </button>
            <span className="hint">
              {images.length + uploading >= MAX_IMAGES ? `${MAX_IMAGES} of ${MAX_IMAGES} pictures.` : "Or paste (Ctrl+V) or drop pictures in the box."}
            </span>
            <input
              ref={fileInput}
              className="sr-only"
              type="file"
              accept="image/*"
              multiple
              id={`${id}-files`}
              aria-label="Choose picture files"
              tabIndex={-1}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                void addFiles(files);
              }}
            />
          </div>
        </>
      ) : null}
      {problem ? <p className="error" role="alert" style={{ marginBlockEnd: 0 }}>{problem}</p> : null}
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}
