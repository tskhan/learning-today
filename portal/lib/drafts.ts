/**
 * Unsent message text kept in the browser (localStorage), so a reload or a closed tab doesn't lose it.
 * Drafts are stored per member, so on a shared computer one member never sees another's draft.
 */
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

const PREFIX = "lt-draft:";
/** Keys from before drafts were stored per member: "lt-draft:new-discussion", "lt-draft:reply-12". */
const LEGACY = /^lt-draft:(new-discussion|reply-\d+)$/;

const store = (): Store | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

export const draftStorageKey = (owner: string, key: string) => `${PREFIX}${owner}:${key}`;

export function readDraft(owner: string, key: string, s: Store | null = store()): string {
  try {
    return s?.getItem(draftStorageKey(owner, key)) ?? "";
  } catch {
    return "";
  }
}

/** Saves the text, or forgets the draft when the text is empty. */
export function writeDraft(owner: string, key: string, md: string, s: Store | null = store()): void {
  try {
    if (md.trim()) s?.setItem(draftStorageKey(owner, key), md);
    else s?.removeItem(draftStorageKey(owner, key));
  } catch {
    // Storage full or turned off: the draft just isn't kept.
  }
}

/**
 * Forgets every unsent draft on this device. Run on logging out: per-member keys keep one member's
 * draft out of another's message box, but the text would still sit in the browser's storage.
 */
export function clearDrafts(s: Store | null = store()): void {
  try {
    if (!s) return;
    const mine: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k?.startsWith(PREFIX)) mine.push(k);
    }
    mine.forEach((k) => s.removeItem(k));
  } catch {
    // Nothing to do.
  }
}

/** Removes drafts saved before they were per member (anyone on the device could see those). */
export function removeLegacyDrafts(s: Store | null = store()): void {
  try {
    if (!s) return;
    const old: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k && LEGACY.test(k)) old.push(k);
    }
    old.forEach((k) => s.removeItem(k));
  } catch {
    // Nothing to do.
  }
}
