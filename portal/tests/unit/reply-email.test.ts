import { describe, expect, it } from "vitest";
import { buildReplyEmail } from "@/lib/reply-email";

const base = { actor: "Hina Helper", threadTitle: 'How do I "start"?', body: "Start with **chapter 1**.", link: "https://portal.example/discussions/7#post-9", profileLink: "https://portal.example/profile#emails" };

describe("buildReplyEmail", () => {
  it("names who replied, by first name, and the discussion", () => {
    expect(buildReplyEmail({ ...base, kind: "reply" }).subject).toBe('Hina replied to your discussion "How do I "start"?"');
    expect(buildReplyEmail({ ...base, kind: "quote" }).subject).toBe('Hina quoted you in "How do I "start"?"');
    expect(buildReplyEmail({ ...base, kind: "mention" }).subject).toBe('Hina mentioned you in "How do I "start"?"');
  });
  it("shows the reply as plain text and links to it", () => {
    const m = buildReplyEmail({ ...base, kind: "reply" });
    expect(m.text).toContain("Start with chapter 1.");
    expect(m.text).toContain(base.link);
    expect(m.html).toContain('href="https://portal.example/discussions/7#post-9"');
    expect(m.html).not.toContain("**");
  });
  it("escapes names and titles in the HTML and says how to turn the emails off", () => {
    const m = buildReplyEmail({ ...base, actor: "<b>X</b>", threadTitle: "<script>", kind: "reply" });
    expect(m.html).not.toContain("<script>");
    expect(m.html).toContain("&lt;b&gt;X&lt;/b&gt;");
    expect(m.text).toContain(base.profileLink);
  });
  it("describes a picture-only reply", () => {
    expect(buildReplyEmail({ ...base, body: "", kind: "reply" }).text).toContain("📷 Picture");
  });
});
