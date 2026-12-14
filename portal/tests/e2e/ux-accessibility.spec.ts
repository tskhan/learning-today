import { expect, test } from "@playwright/test";
import { adminClient, createMember, loginAs } from "../helpers/members";
import { makePng } from "../helpers/png";

type Member = Awaited<ReturnType<typeof createMember>>;

async function thread(m: Member, title: string) {
  const { data, error } = await m.client.from("threads").insert({ title, body_md: "How do I start?" }).select("id").single();
  expect(error).toBeNull();
  return data!.id as number;
}

test("a draft belongs to the member who wrote it, not to everyone on the computer", async ({ page }) => {
  const asker = await createMember();
  const other = await createMember();
  const t = await thread(asker, `Shared computer ${Date.now()}`);
  await loginAs(page, asker);
  await page.goto(`/discussions/${t}`);
  await page.getByLabel("Your reply").click();
  await page.keyboard.type("Private half-thought");
  await page.waitForTimeout(800);
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("lt-draft:")));
  expect(keys).toEqual([`lt-draft:${asker.id}:reply-${t}`]);

  await page.context().clearCookies();
  await loginAs(page, other);
  await page.goto(`/discussions/${t}`);
  await expect(page.getByLabel("Your reply")).toBeVisible();
  await expect(page.getByLabel("Your reply")).not.toContainText("Private half-thought");
  await expect(page.getByText("Draft restored")).toHaveCount(0);
});

test("old shared drafts are removed", async ({ page }) => {
  const m = await createMember();
  const t = await thread(m, `Old draft ${Date.now()}`);
  await loginAs(page, m);
  await page.evaluate((id) => localStorage.setItem(`lt-draft:reply-${id}`, "someone else's words"), t);
  await page.goto(`/discussions/${t}`);
  await expect(page.getByLabel("Your reply")).toBeVisible();
  await expect(page.getByLabel("Your reply")).not.toContainText("someone else's words");
  await expect.poll(() => page.evaluate((id) => localStorage.getItem(`lt-draft:reply-${id}`), t)).toBeNull();
});

test("the formatting toolbar is one Tab stop; arrow keys move along it", async ({ page }) => {
  const m = await createMember();
  const t = await thread(m, `Toolbar ${Date.now()}`);
  await loginAs(page, m);
  await page.goto(`/discussions/${t}`);
  const bar = page.getByRole("toolbar", { name: "Formatting" });
  await expect(bar.getByRole("button", { name: "Bold" })).toBeEnabled();
  await expect(bar.locator('button[tabindex="0"]')).toHaveCount(1);
  await bar.getByRole("button", { name: "Bold" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(bar.getByRole("button", { name: "Italic" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(bar.getByRole("button", { name: "Link" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(bar.getByRole("button", { name: "Bold" })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(bar.getByRole("button", { name: "Link" })).toBeFocused();
  await expect(bar.locator('button[tabindex="0"]')).toHaveAccessibleName("Link");
  // Dialogs sit inside a page that has its own h1, so their title is an h2.
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog").getByRole("heading", { level: 2, name: "Add a link" })).toBeVisible();
});

test("the @mention list is tied to the message box for screen readers", async ({ page }) => {
  const asker = await createMember();
  const stamp = Date.now();
  await createMember({ name: `Aria Amin${stamp}` });
  await createMember({ name: `Aria Baig${stamp}` });
  const t = await thread(asker, `Mention list ${stamp}`);
  await loginAs(page, asker);
  await page.goto(`/discussions/${t}`);
  const box = page.getByLabel("Your reply");
  await box.click();
  await page.keyboard.type("@Aria");
  const list = page.getByRole("listbox", { name: "Classmates" });
  await expect(list).toBeVisible();
  const listId = await list.getAttribute("id");
  await expect(box).toHaveAttribute("aria-controls", listId!);
  await expect(box).toHaveAttribute("aria-autocomplete", "list");
  const first = await list.getByRole("option").first().getAttribute("id");
  await expect(box).toHaveAttribute("aria-activedescendant", first!);
  await page.keyboard.press("ArrowDown");
  const second = await list.getByRole("option").nth(1).getAttribute("id");
  await expect(box).toHaveAttribute("aria-activedescendant", second!);
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(box).not.toHaveAttribute("aria-activedescendant", /.+/);
});

test("reactions show at once; Escape closes the picker", async ({ page }) => {
  const m = await createMember();
  const t = await thread(m, `React ${Date.now()}`);
  await loginAs(page, m);
  await page.goto(`/discussions/${t}`);
  const add = page.getByRole("button", { name: "Add a reaction" }).first();
  await add.click();
  await expect(page.getByRole("group", { name: "Reactions" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("group", { name: "Reactions" })).toHaveCount(0);
  await expect(add).toBeFocused();
  // a click elsewhere closes it too
  await add.click();
  await page.getByRole("heading", { level: 1 }).click();
  await expect(page.getByRole("group", { name: "Reactions" })).toHaveCount(0);
  await add.click();
  await page.getByRole("button", { name: "React with 💡" }).click();
  await expect(page.getByRole("button", { name: "💡 1" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await adminClient().from("reactions").select("emoji").eq("thread_id", t)).data).toEqual([{ emoji: "💡" }]);
});

test("Clear empties the discussion search box", async ({ page }) => {
  const m = await createMember();
  await loginAs(page, m);
  await page.goto("/discussions");
  await page.getByLabel("Search discussions").fill("nothing-matches-this");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/q=nothing-matches-this/);
  await page.getByRole("link", { name: "Clear" }).click();
  await expect(page).not.toHaveURL(/q=/);
  await expect(page.getByLabel("Search discussions")).toHaveValue("");
});

test("the user menu closes with Escape, a click outside, or moving to another page", async ({ page }) => {
  const m = await createMember();
  await loginAs(page, m);
  await page.goto("/");
  const menu = page.locator("details.user-menu");
  const summary = menu.locator("summary");
  await summary.click();
  await expect(menu).toHaveAttribute("open", "");
  await page.keyboard.press("Escape");
  await expect(menu).not.toHaveAttribute("open", "");
  await expect(summary).toBeFocused();
  await summary.click();
  await page.locator("main h1").first().click();
  await expect(menu).not.toHaveAttribute("open", "");
  await summary.click();
  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page).toHaveURL(/\/profile/);
  await expect(menu).not.toHaveAttribute("open", "");
});

test("the admin menu marks the current section", async ({ page }) => {
  const admin = await createMember({ role: "admin" });
  await loginAs(page, admin);
  await page.goto("/admin/members");
  const nav = page.getByRole("navigation", { name: "Admin" });
  await expect(nav.getByRole("link", { name: "Members" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Classes" })).not.toHaveAttribute("aria-current", "page");
});

test("a class that doesn't exist keeps the portal menu and still answers 404", async ({ page }) => {
  const m = await createMember();
  await loginAs(page, m);
  const res = await page.goto("/classes/98765");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Portal" })).toBeVisible();
});

test("logging out clears unsent drafts from the browser", async ({ page }) => {
  const m = await createMember();
  const t = await thread(m, `Log out draft ${Date.now()}`);
  await loginAs(page, m);
  await page.goto(`/discussions/${t}`);
  await page.getByLabel("Your reply").click();
  await page.keyboard.type("Not for the next person");
  const drafts = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("lt-draft:")));
  await expect.poll(drafts).toEqual([`lt-draft:${m.id}:reply-${t}`]);
  await page.locator("details.user-menu summary").click();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(await drafts()).toEqual([]);
});

test("Mark all as read clears the bell's count straight away", async ({ page }) => {
  const m = await createMember();
  const other = await createMember();
  const t = await thread(m, `Bell ${Date.now()}`);
  await other.client.from("posts").insert({ thread_id: t, body_md: "An answer" });
  await loginAs(page, m, "/notifications");
  const bell = page.getByRole("link", { name: /Notifications/ }).first();
  await expect(bell).toHaveAccessibleName("Notifications, 1 new");
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(bell).toHaveAccessibleName("Notifications");
});

test("choosing a reply to quote keeps the text and pictures already added", async ({ page }) => {
  const m = await createMember();
  const other = await createMember();
  const t = await thread(m, `Quote keeps ${Date.now()}`);
  await other.client.from("posts").insert({ thread_id: t, body_md: "Worth quoting" });
  await loginAs(page, m, `/discussions/${t}`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Your reply").click();
  await page.keyboard.type("My answer");
  await page.locator("#reply-form input[type=file]").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: makePng(320, 200, [196, 95, 0]) });
  await expect(page.locator("#reply-form .attachments img")).toHaveCount(1);
  await page.locator("article.post", { hasText: "Worth quoting" }).getByRole("link", { name: "Reply" }).click();
  await expect(page.getByText("Replying to")).toBeVisible();
  await expect(page.locator("#reply-form .attachments img")).toHaveCount(1);
  await expect(page.getByLabel("Your reply")).toContainText("My answer");
});
