import { expect, test, type Page } from "@playwright/test";
import { adminClient, createClassFixture, createMember, loginAs } from "../helpers/members";
import { clearOutbox, sentEmails } from "../helpers/outbox";

type Member = Awaited<ReturnType<typeof createMember>>;

test.beforeEach(async () => {
  await clearOutbox();
});

async function thread(m: Member, title: string, extra: Record<string, unknown> = {}) {
  const { data, error } = await m.client.from("threads").insert({ title, body_md: "How do I start?", ...extra }).select("id").single();
  if (error) throw error;
  return data.id as number;
}
const row = (page: Page, title: string) => page.locator(".thread-list li", { hasText: title });

test("react to a reply, see who reacted, and take it back", async ({ page }) => {
  const asker = await createMember({ name: "Sana Malik" });
  const fan = await createMember({ name: "Faraz Fan" });
  const t = await thread(asker, `React ${Date.now()}`);
  await asker.client.from("posts").insert({ thread_id: t, body_md: "Here's my tip" });
  await loginAs(page, fan);
  await page.goto(`/discussions/${t}`);
  const post = page.locator("article.post", { hasText: "Here's my tip" });
  await post.getByRole("button", { name: "Add a reaction" }).click();
  await post.getByRole("button", { name: "React with 👍" }).click();
  const chip = page.locator("article.post", { hasText: "Here's my tip" }).getByRole("button", { name: /👍 1/ });
  await expect(chip).toBeVisible();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(chip).toHaveAttribute("title", "Faraz Fan");
  await chip.click();
  await expect(page.locator("article.post", { hasText: "Here's my tip" }).getByRole("button", { name: /👍 1/ })).toHaveCount(0);
});

test("a new discussion gets a topic; the list shows it and can be filtered by it", async ({ page }) => {
  const m = await createMember();
  await loginAs(page, m);
  const title = `Topic ${Date.now()}`;
  await page.goto("/discussions/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Topic").selectOption("Homework help");
  await page.getByLabel("Message").click();
  await page.keyboard.type("Where do we hand in homework 3?");
  await page.getByRole("button", { name: "Post discussion" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.goto("/discussions");
  await expect(row(page, title).getByText("Homework help")).toBeVisible();
  await page.getByLabel("Topic").selectOption("Tools & setup");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(row(page, title)).toHaveCount(0);
  await page.getByLabel("Topic").selectOption("Homework help");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(row(page, title)).toBeVisible();
});

test("Exam preparation: open it from the dashboard, ask there, and see only exam discussions", async ({ page }) => {
  const m = await createMember();
  const other = `Not the exam ${Date.now()}`;
  await thread(m, other);
  await loginAs(page, m);
  await page.getByRole("link", { name: /Exam preparation/ }).click();
  await expect(page.getByRole("heading", { name: "Exam preparation", level: 1 })).toBeVisible();
  await expect(row(page, other)).toHaveCount(0);
  await page.getByRole("link", { name: "Ask or share" }).click();
  await expect(page.getByLabel("Topic")).toHaveValue("Exam preparation");
  const title = `Exam question ${Date.now()}`;
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Message").click();
  await page.keyboard.type("Is Chapter 3 in Exam 1?");
  await page.getByRole("button", { name: "Post discussion" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.goto("/discussions");
  await page.getByRole("link", { name: /ask anything about the exam/ }).click();
  await expect(row(page, title)).toBeVisible();
});

test("search finds discussions by title, question or reply, and Mine shows only your own", async ({ page }) => {
  const me = await createMember();
  const other = await createMember();
  const word = `zebra${Date.now()}`;
  const byTitle = `About ${word}`;
  const byReply = `Plain title ${Date.now()}`;
  await thread(other, byTitle);
  const t2 = await thread(other, byReply);
  await other.client.from("posts").insert({ thread_id: t2, body_md: `The answer mentions ${word} somewhere` });
  const mine = `My own ${Date.now()}`;
  await thread(me, mine);

  await loginAs(page, me);
  await page.goto("/discussions");
  await page.getByLabel("Search discussions").fill(word);
  await page.getByRole("button", { name: "Search" }).click();
  await expect(row(page, byTitle)).toBeVisible();
  await expect(row(page, byReply)).toBeVisible();
  await expect(row(page, mine)).toHaveCount(0);

  await page.goto("/discussions");
  await page.getByRole("navigation", { name: "Show" }).getByRole("link", { name: "Mine", exact: true }).click();
  await expect(row(page, mine)).toBeVisible();
  await expect(row(page, byTitle)).toHaveCount(0);
});

test("typing @ suggests classmates; the mentioned member is notified and emailed", async ({ page }) => {
  const asker = await createMember();
  const writer = await createMember({ name: "Wali Writer" });
  const stamp = Date.now();
  const target = await createMember({ name: `Hina Helper${stamp}` });
  const t = await thread(asker, `Mention ${stamp}`);
  await loginAs(page, writer);
  await page.goto(`/discussions/${t}`);
  await page.getByLabel("Your reply").click();
  await page.keyboard.type(`Ask @Hina Helper${String(stamp).slice(0, 3)}`);
  await page.getByRole("option", { name: target.name }).click();
  await page.keyboard.type("she knows this");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.locator("article.post", { hasText: `@${target.name}` })).toBeVisible();

  await expect.poll(async () => (await sentEmails(target.email)).length, { timeout: 15_000 }).toBe(1);
  expect((await sentEmails(target.email))[0].subject).toBe(`Wali mentioned you in "Mention ${stamp}"`);
  const { data } = await adminClient().from("notifications").select("kind").eq("user_id", target.id).eq("thread_id", t);
  expect(data).toEqual([{ kind: "mention" }]);
});

test("a half-written reply is kept as a draft and cleared once posted", async ({ page }) => {
  const m = await createMember();
  const t = await thread(m, `Draft ${Date.now()}`);
  await loginAs(page, m);
  await page.goto(`/discussions/${t}`);
  await page.getByLabel("Your reply").click();
  await page.keyboard.type("Not finished yet");
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByLabel("Your reply")).toContainText("Not finished yet");
  await expect(page.getByText("Draft restored")).toBeVisible();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.locator("article.post", { hasText: "Not finished yet" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Your reply")).not.toContainText("Not finished yet");
});

test("authors show with their initials", async ({ page }) => {
  const m = await createMember({ name: "Zara Qureshi" });
  const t = await thread(m, `Initials ${Date.now()}`);
  await loginAs(page, m);
  await page.goto(`/discussions/${t}`);
  await expect(page.locator("article.post").first().locator(".avatar")).toHaveText("ZQ");
});

test("the list shows 50 discussions at a time, with Show more", async ({ page }) => {
  const m = await createMember();
  // No author, so the posting-speed limit (per member) doesn't apply to this bulk setup.
  const rows = Array.from({ length: 51 }, (_, i) => ({ title: `Bulk ${Date.now()} ${i}`, body_md: "x", author_id: null }));
  const { error } = await adminClient().from("threads").insert(rows);
  expect(error).toBeNull();
  await loginAs(page, m);
  await page.goto("/discussions");
  await expect(page.locator(".thread-list > li")).toHaveCount(50);
  await page.getByRole("link", { name: "Show more" }).click();
  await expect.poll(() => page.locator(".thread-list > li").count()).toBeGreaterThan(50);
});

test("mentioning a student in a draft class's question thread neither notifies nor emails them", async ({ page }) => {
  const cls = await createClassFixture({ status: "draft" });
  await adminClient().from("classes").update({ status: "published" }).eq("id", cls.classId);
  await adminClient().from("classes").update({ status: "draft" }).eq("id", cls.classId);
  const { data: t } = await adminClient().from("threads").select("id").eq("class_id", cls.classId).eq("is_class_thread", true).single();
  const stamp = Date.now();
  const student = await createMember({ name: `Sana Student${stamp}` });
  const fellowAdmin = await createMember({ role: "admin", name: `Ali Admin${stamp}` });
  const admin = await createMember({ role: "admin" });
  await loginAs(page, admin, `/discussions/${t!.id}`);
  await page.getByLabel("Your reply").click();
  await page.keyboard.type(`Draft note for @${student.name} and @${fellowAdmin.name} `);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.locator("article.post", { hasText: "Draft note" })).toBeVisible();

  await expect.poll(async () => (await sentEmails(fellowAdmin.email)).length, { timeout: 15_000 }).toBe(1);
  expect(await sentEmails(student.email)).toHaveLength(0);
  const { data } = await adminClient().from("notifications").select("user_id").eq("thread_id", t!.id).eq("kind", "mention");
  expect(data).toEqual([{ user_id: fellowAdmin.id }]);
});
