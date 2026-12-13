import { describe, expect, it } from "vitest";
import { clearDrafts, draftStorageKey, readDraft, removeLegacyDrafts, writeDraft } from "@/lib/drafts";

function memoryStore() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    map: m,
  };
}

describe("drafts", () => {
  it("keeps each member's drafts apart", () => {
    const s = memoryStore();
    writeDraft("alice", "reply-5", "hello from Alice", s);
    expect(readDraft("alice", "reply-5", s)).toBe("hello from Alice");
    expect(readDraft("bob", "reply-5", s)).toBe("");
    expect(draftStorageKey("alice", "reply-5")).toBe("lt-draft:alice:reply-5");
  });

  it("forgets a draft when the text is emptied", () => {
    const s = memoryStore();
    writeDraft("alice", "new-discussion", "x", s);
    writeDraft("alice", "new-discussion", "   ", s);
    expect(s.map.size).toBe(0);
  });

  it("removes the old shared drafts and nothing else", () => {
    const s = memoryStore();
    s.setItem("lt-draft:new-discussion", "old");
    s.setItem("lt-draft:reply-12", "old");
    s.setItem("lt-draft:alice:reply-12", "mine");
    s.setItem("theme", "dark");
    removeLegacyDrafts(s);
    expect([...s.map.keys()].sort()).toEqual(["lt-draft:alice:reply-12", "theme"]);
  });

  it("logging out clears every draft on the device and nothing else", () => {
    const s = memoryStore();
    writeDraft("alice", "reply-5", "half a thought", s);
    writeDraft("bob", "new-discussion", "another", s);
    s.setItem("lt-draft:reply-12", "old");
    s.setItem("theme", "dark");
    clearDrafts(s);
    expect([...s.map.keys()]).toEqual(["theme"]);
  });

  it("copes with storage being unavailable", () => {
    const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("full"); }, removeItem: () => {}, key: () => null, length: 0 };
    expect(readDraft("a", "b", broken)).toBe("");
    expect(() => writeDraft("a", "b", "text", broken)).not.toThrow();
    expect(readDraft("a", "b", null)).toBe("");
  });
});
