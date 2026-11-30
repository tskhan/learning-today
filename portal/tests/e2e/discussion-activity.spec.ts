import { expect, test, type Page } from "@playwright/test";
import { adminClient, createMember, loginAs } from "../helpers/members";
import { clearOutbox, sentEmails } from "../helpers/outbox";

type Member = Awaited<ReturnType<typeof createMember>>;

test.beforeEach(async () => {
  await clearOutbox();
});

async function thread(m: Member, title: string) {
  const { data, error } = await m.client.from("threads").insert({ title, body_md: "How do I start?" }).select("id").single();
  if (error) throw error;
  return data.id as number;
}
async function replyInPortal(page: Page, threadId: number, text: string) {
  await page.goto(`/discussions/${threadId}`);
  await page.getByLabel("Your reply").click();
  await page.keyboard.type(text);
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.locator("article.post", { hasText: text })).toBeVisible();
}
const row = (page: Page, title: string) => page.locator(".thread-list li", { hasText: title });

test("unread replies are marked in the list and the thread opens at the first new reply", async ({ page }) => {
  const asker = await createMember();
  const helper = await createMember({ name: "Hina Helper" });
  const title = `Unread ${Date.now()}`;
  const t = await thread(asker, title);
  await loginAs(page, asker);
  await page.goto(`/discussions/${t}`); // read it once
  await helper.client.from("posts").insert({ thread_id: t, body_md: "First tip" });
  await helper.client.from("posts").insert({ thread_id: t, body_md: "Second tip" });

  await page.goto("/discussions");
  await expect(row(page, title).getByText("2 new")).toBeVisible();
  await row(page, title).getByRole("link", { name: title }).click();
  await expect(page).toHaveURL(new RegExp(`/discussions/${t}#new`));
  await expect(page.locator("#new")).toContainText("New since your last visit");
  await page.goto("/discussions");
  await expect(row(page, title).getByText(/new/)).toHaveCount(0);
});

test("someone else's new discussion shows as New until opened", async ({ page }) => {
  const other = await createMember();
  const reader = await createMember();
  const title = `Fresh ${Date.now()}`;
  const t = await thread(other, title);
  await loginAs(page, reader);
  await page.goto("/discussions");
  await expect(row(page, title).getByText("New", { exact: true })).toBeVisible();
  await page.goto(`/discussions/${t}`);
  await page.goto("/discussions");
  await expect(row(page, title).getByText("New", { exact: true })).toHaveCount(0);
});

test("a reply notifies the asker in the portal and by email; opening the discussion clears it", async ({ page, browser }) => {
  const asker = await createMember();
  const helper = await createMember({ name: "Hina Helper" });
  const title = `Notify ${Date.now()}`;
  const t = await thread(asker, title);

  const hctx = await browser.newContext();
  const hpage = await hctx.newPage();
  await loginAs(hpage, helper);
  await replyInPortal(hpage, t, "Start with the first chapter.");
  await hctx.close();

  await expect.poll(async () => (await sentEmails(asker.email)).length, { timeout: 15_000 }).toBe(1);
  const mail = (await sentEmails(asker.email))[0];
  expect(mail.subject).toBe(`Hina replied to your discussion "${title}"`);
  expect(mail.text).toContain("Start with the first chapter.");
  expect(mail.html).toContain(`/discussions/${t}#post-`);
  expect(await sentEmails(helper.email)).toHaveLength(0);

  await loginAs(page, asker);
  const bell = page.getByRole("link", { name: /Notifications/ });
  await expect(bell).toContainText("1");
  await bell.click();
  await expect(page.getByText(`Hina Helper replied to your discussion "${title}"`)).toBeVisible();
  await page.getByRole("link", { name: new RegExp(`replied to your discussion "${title}"`) }).click();
  await expect(page).toHaveURL(new RegExp(`/discussions/${t}`));
  await expect(page.getByRole("link", { name: /Notifications/ })).not.toContainText("1");
});

test("quoting someone notifies them; reply emails can be turned off in Profile", async ({ page, browser }) => {
  const asker = await createMember();
  const helper = await createMember({ name: "Hina Helper" });
  const quoter = await createMember({ name: "Qasim Quoter" });
  const t = await thread(asker, `Quote ${Date.now()}`);
  const { data: hp } = await helper.client.from("posts").insert({ thread_id: t, body_md: "My tip" }).select("id").single();

  await loginAs(page, helper);
  await page.goto("/profile");
  await page.getByLabel("Email me when someone replies to me, quotes me or mentions me").uncheck();
  await page.getByRole("button", { name: "Save email settings" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  const qctx = await browser.newContext();
  const qpage = await qctx.newPage();
  await loginAs(qpage, quoter);
  await qpage.goto(`/discussions/${t}?reply=${hp!.id}#reply-form`);
  await qpage.getByLabel("Your reply").click();
  await qpage.keyboard.type("Agree with this");
  await qpage.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(qpage.locator("article.post", { hasText: "Agree with this" })).toBeVisible();
  await qctx.close();

  await expect.poll(async () => (await sentEmails(asker.email)).length, { timeout: 15_000 }).toBe(1);
  expect(await sentEmails(helper.email)).toHaveLength(0); // turned off
  await page.goto("/notifications");
  await expect(page.getByText(/Qasim Quoter quoted you in/)).toBeVisible(); // still shown in the portal
});

test("the asker marks a reply as the answer; the list shows Solved and filters by Solved and Unanswered", async ({ page }) => {
  const asker = await createMember();
  const helper = await createMember({ name: "Hina Helper" });
  const stamp = Date.now();
  const solvedTitle = `Solved ${stamp}`;
  const openTitle = `Open ${stamp}`;
  const t = await thread(asker, solvedTitle);
  await thread(asker, openTitle);
  await helper.client.from("posts").insert({ thread_id: t, body_md: "Use the second link." });

  await loginAs(page, asker);
  await page.goto(`/discussions/${t}`);
  const answer = page.locator("article.post", { hasText: "Use the second link." });
  await answer.getByRole("button", { name: "Mark as answer" }).click();
  await expect(answer.getByText("✓ Answer")).toBeVisible();
  await expect(page.getByRole("link", { name: /Answered by Hina Helper/ })).toBeVisible();

  await page.goto("/discussions");
  await expect(row(page, solvedTitle).getByText("✓ Solved")).toBeVisible();
  await page.getByRole("navigation", { name: "Show" }).getByRole("link", { name: "Solved", exact: true }).click();
  await expect(row(page, solvedTitle)).toBeVisible();
  await expect(row(page, openTitle)).toHaveCount(0);
  await page.getByRole("navigation", { name: "Show" }).getByRole("link", { name: "Unanswered", exact: true }).click();
  await expect(row(page, openTitle)).toBeVisible();
  await expect(row(page, solvedTitle)).toHaveCount(0);

  await page.goto(`/discussions/${t}`);
  await page.locator("article.post", { hasText: "Use the second link." }).getByRole("button", { name: "Unmark answer" }).click();
  await expect(page.getByText("✓ Answer")).toHaveCount(0);
});

test("only the asker or an admin sees Mark as answer", async ({ page }) => {
  const asker = await createMember();
  const helper = await createMember();
  const t = await thread(asker, `Who marks ${Date.now()}`);
  await helper.client.from("posts").insert({ thread_id: t, body_md: "A tip" });
  await loginAs(page, helper);
  await page.goto(`/discussions/${t}`);
  await expect(page.getByRole("button", { name: "Mark as answer" })).toHaveCount(0);
  const admin = await createMember({ role: "admin" });
  await page.context().clearCookies();
  await loginAs(page, admin);
  await page.goto(`/discussions/${t}`);
  await expect(page.getByRole("button", { name: "Mark as answer" })).toHaveCount(1);
  void adminClient;
});
