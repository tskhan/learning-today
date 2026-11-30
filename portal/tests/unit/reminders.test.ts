import { describe, expect, it } from "vitest";
import { buildReminderEmail, reminderContent } from "@/lib/reminder-email";
import { readUnsubscribeToken, unsubscribeToken } from "@/lib/unsubscribe";
import type { ClassRef } from "@/lib/status";

const NOW = new Date("2026-12-10T12:00:00Z");
const hw = (id: number, classId: number, classNumber: number, title: string, deadline: string | null) => ({
  id, classId, classNumber, title, deadline, handinExpected: false,
});
const CLASSES: ClassRef[] = [
  { id: 3, number: 3, title: "Agents", classDate: "2026-12-08", homework: [hw(31, 3, 3, "Build an agent", "2026-12-20T18:59:00Z")] },
  { id: 2, number: 2, title: "Prompts", classDate: "2026-12-01", homework: [hw(21, 2, 2, "Prompt drill", "2026-12-05T18:59:00Z")] },
  { id: 1, number: 1, title: "Intro", classDate: "2026-11-24", homework: [hw(11, 1, 1, "Set up", "2026-11-25T18:59:00Z")] },
];
const JOINED = "2026-11-28T00:00:00Z"; // after class 1's homework was due: that one is catch-up

describe("reminder content", () => {
  it("lists reviewed and unreviewed classes and homework not done, by kind", () => {
    const c = reminderContent(CLASSES, new Set([1]), new Set(), JOINED, NOW)!;
    expect(c.reviewed.map((x) => x.number)).toEqual([1]);
    expect(c.unreviewed.map((x) => x.number)).toEqual([2, 3]);
    expect(c.overdue.map((h) => h.title)).toEqual(["Prompt drill"]);
    expect(c.due.map((h) => h.title)).toEqual(["Build an agent"]);
    expect(c.catchup.map((h) => h.title)).toEqual(["Set up"]);
  });

  it("is null when everything is reviewed and done", () => {
    expect(reminderContent(CLASSES, new Set([1, 2, 3]), new Set([11, 21, 31]), JOINED, NOW)).toBeNull();
  });
});

describe("reminder email", () => {
  const content = reminderContent(CLASSES, new Set([1]), new Set([11]), JOINED, NOW)!;
  const mail = buildReminderEmail({ name: "Ayesha Khan", content, siteUrl: "https://portal.example", unsubscribeLink: "https://portal.example/unsubscribe?t=abc" });

  it("sums up what's left in the subject and greets by first name", () => {
    expect(mail.subject).toBe("Batch 91: 2 classes to review, 2 homework to do");
    expect(mail.text).toContain("Hi Ayesha, here's where you are in Batch 91. You've reviewed 1 of 3 classes.");
  });

  it("links each class and homework, shows deadlines in Pakistan time, and has an unsubscribe link", () => {
    expect(mail.text).toContain("- Class 2: Prompts: https://portal.example/classes/2");
    expect(mail.text).toContain("Class 3: Build an agent (due 20 Dec 2026, 11:59 pm)");
    expect(mail.text).toContain("Reviewed\n- Class 1");
    expect(mail.text).not.toContain("catch-up"); // class 1 homework is done
    expect(mail.html).toContain('href="https://portal.example/unsubscribe?t=abc"');
    expect(mail.html).toContain("Unsubscribe from these reminders");
  });

  it("escapes class titles in the HTML", () => {
    const evil = reminderContent([{ ...CLASSES[2], title: "<b>x</b>" }], new Set(), new Set([11]), JOINED, NOW)!;
    const html = buildReminderEmail({ name: "A", content: evil, siteUrl: "https://p", unsubscribeLink: "https://p/u" }).html;
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html).not.toContain("<b>x</b>");
  });
});

describe("unsubscribe token", () => {
  const id = "0d8f9a52-3c1b-4d7e-9f00-1a2b3c4d5e6f";
  it("reads back the member it was made for, and refuses edits or another key", async () => {
    const t = await unsubscribeToken(id, "key-1");
    expect(await readUnsubscribeToken(t, "key-1")).toBe(id);
    expect(await readUnsubscribeToken(t, "key-2")).toBeNull();
    const other = "11111111-2222-4333-8444-555555555555";
    expect(await readUnsubscribeToken(`${other}.${t.split(".")[1]}`, "key-1")).toBeNull();
    expect(await readUnsubscribeToken("nonsense", "key-1")).toBeNull();
    expect(await readUnsubscribeToken(undefined, "key-1")).toBeNull();
  });
});
