import { expect, test } from "@playwright/test";
import { createMember, loginAs } from "../helpers/members";
import { SECRET_KEY } from "../helpers/env";
import { signTime } from "../../lib/signed-time";

const MIN = 60_000;
/** A form timestamp or last-seen cookie signed like the server does, `minutesAgo` minutes in the past. */
const signedAgo = (purpose: string, minutesAgo: number) => signTime(Date.now() - minutesAgo * MIN, `${purpose}:${SECRET_KEY}`);

test("a sign-in form sent after 10 minutes is refused, keeps the email, and works when sent again", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.locator('input[name="form_ts"]').evaluate((el, v) => ((el as HTMLInputElement).value = v), await signedAgo("form", 11));
  await page.getByLabel("Email").fill("someone@test.dev");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("This page timed out after 10 minutes. Please try again.")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue("someone@test.dev");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("If that email has an account, a reset link is on its way.")).toBeVisible();
});

test("logging in from a page left open over 10 minutes asks again, without keeping the password", async ({ page }) => {
  const m = await createMember();
  await page.goto("/login");
  await page.locator('input[name="form_ts"]').evaluate((el, v) => ((el as HTMLInputElement).value = v), await signedAgo("form", 11));
  await page.getByLabel("Email").fill(m.email);
  await page.getByLabel("Password", { exact: true }).fill(m.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("This page timed out after 10 minutes.")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(m.email);
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
  await page.getByLabel("Password", { exact: true }).fill(m.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL("/");
});

test("every sign-in form carries a timestamp", async ({ page }) => {
  for (const [path, forms] of [["/login", 1], ["/signup", 1], ["/forgot-password", 1], ["/verify-email?email=a%40b.cd", 2]] as const) {
    await page.goto(path);
    expect(await page.locator('form input[name="form_ts"]').count(), path).toBe(forms);
  }
  // the new-password form only shows to someone signed in from a reset link opened in this browser
  const m = await createMember();
  await loginAs(page, m);
  await page.context().addCookies([{ name: "lt_recovery", value: await signedAgo(`recovery:${m.id}`, 0), url: "http://localhost:3000" }]);
  await page.goto("/reset-password");
  await expect(page.locator('form input[name="form_ts"]')).toHaveCount(1);
});

test("a signed-in member can't change the password without a reset link", async ({ page }) => {
  const m = await createMember();
  await loginAs(page, m);
  await page.goto("/reset-password");
  await expect(page.getByText("Your reset link has expired.")).toBeVisible();
  await expect(page.getByLabel("New password", { exact: true })).toHaveCount(0);
});

test("a reset link expires 15 minutes after it was opened, and is tied to its member", async ({ page }) => {
  const m = await createMember();
  const other = await createMember();
  await loginAs(page, m);
  const url = "http://localhost:3000";
  await page.context().addCookies([{ name: "lt_recovery", value: await signedAgo(`recovery:${m.id}`, 16), url }]);
  await page.goto("/reset-password");
  await expect(page.getByText("Your reset link has expired.")).toBeVisible();
  await page.context().addCookies([{ name: "lt_recovery", value: await signedAgo(`recovery:${other.id}`, 0), url }]);
  await page.goto("/reset-password");
  await expect(page.getByText("Your reset link has expired.")).toBeVisible();
});

test("an idle browser is signed out of the new-password page too", async ({ page, context }) => {
  const m = await createMember();
  await loginAs(page, m);
  const url = "http://localhost:3000";
  await context.addCookies([
    { name: "lt_recovery", value: await signedAgo(`recovery:${m.id}`, 0), url },
    { name: "lt_seen", value: await signedAgo("seen", 31), url },
  ]);
  await page.goto("/reset-password");
  await expect(page).toHaveURL(/\/login\?timeout=1/);
});

test("a sign-in page says when it has timed out", async ({ page }) => {
  await page.clock.install();
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await expect(page.getByText(/timed out/)).toHaveCount(0);
  await page.clock.fastForward(10 * MIN + 1000);
  await expect(page.getByText("This page has timed out. Sending it will ask you to try again.")).toBeVisible();
});

test("a member inactive for over 30 minutes is signed out, then sent back after logging in", async ({ page, context }) => {
  const m = await createMember();
  await loginAs(page, m);
  await context.addCookies([{ name: "lt_seen", value: await signedAgo("seen", 31), url: "http://localhost:3000" }]);
  await page.goto("/classes");
  await expect(page).toHaveURL(/\/login\?.*timeout=1/);
  await expect(page.getByText("You were signed out after 30 minutes without activity.")).toBeVisible();
  await page.getByLabel("Email").fill(m.email);
  await page.getByLabel("Password", { exact: true }).fill(m.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL("/classes");
});

test("a member back after more than a day, when the browser has dropped the last-seen cookie, logs in again", async ({ page, context }) => {
  const m = await createMember();
  await loginAs(page, m);
  await context.clearCookies({ name: "lt_seen" });
  await page.goto("/classes");
  await expect(page).toHaveURL(/\/login\?.*timeout=1/);
});

test("an idle tab doesn't sign out a tab in use, and its warning goes away", async ({ page, context }) => {
  await context.clock.install();
  const m = await createMember();
  await loginAs(page, m);
  const idle = await context.newPage();
  await idle.goto("/classes");
  // Let the new tab finish starting (its timers run on the fake clock) before time jumps.
  await idle.waitForLoadState("networkidle");
  await context.clock.runFor(2000);
  await context.clock.fastForward(29 * MIN + 1000);
  const warning = idle.getByRole("dialog", { name: "You'll be signed out soon" });
  await expect(warning).toBeVisible();
  await page.getByRole("button", { name: "Stay signed in" }).click();
  await context.clock.fastForward(10 * MIN);
  await expect(warning).toBeHidden();
  await expect(idle).toHaveURL("/classes");
  await idle.reload();
  await expect(idle).toHaveURL("/classes");
});

test("a recently active member isn't signed out", async ({ page, context }) => {
  const m = await createMember();
  await loginAs(page, m);
  await context.addCookies([{ name: "lt_seen", value: await signedAgo("seen", 20), url: "http://localhost:3000" }]);
  await page.goto("/classes");
  await expect(page).toHaveURL("/classes");
});

test("the portal warns a minute before signing out, and Stay signed in keeps you in", async ({ page }) => {
  await page.clock.install();
  const m = await createMember();
  await loginAs(page, m);
  await page.clock.fastForward(29 * MIN + 1000);
  const dialog = page.getByRole("dialog", { name: "You'll be signed out soon" });
  await expect(dialog).toBeVisible();
  // The safe choice has the focus, so pressing Enter by habit doesn't sign anyone out.
  await expect(dialog.getByRole("button", { name: "Stay signed in" })).toBeFocused();
  // Opening the warning isn't activity: it stays up past the next check.
  await page.clock.fastForward(20_000);
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Stay signed in" }).click();
  await expect(dialog).toBeHidden();
  await page.clock.fastForward(20 * MIN);
  // The browser fires the dialog's "close" event a moment after the click; on a slow page that can
  // land after the jump above. Firing it here makes that case certain: it must not count as activity.
  await page.locator("dialog.modal").evaluate((d) => d.dispatchEvent(new Event("close")));
  await expect(page).toHaveURL("/");
  await page.clock.fastForward(11 * MIN);
  await expect(page).toHaveURL(/\/login\?.*timeout=1/);
  await expect(page.getByText("You were signed out after 30 minutes without activity.")).toBeVisible();
});

test("typing counts as activity, so writing a long reply doesn't time out", async ({ page }) => {
  await page.clock.install();
  const m = await createMember();
  await loginAs(page, m);
  await page.clock.fastForward(25 * MIN);
  await page.keyboard.press("Shift");
  await page.clock.fastForward(25 * MIN);
  await expect(page.getByRole("dialog", { name: "You'll be signed out soon" })).toHaveCount(0);
  await expect(page).toHaveURL("/");
});

test("a prefetch header doesn't skip the security policy or the idle sign-out", async ({ page, context }) => {
  const m = await createMember();
  await loginAs(page, m);
  const prefetch = { purpose: "prefetch", "next-router-prefetch": "1" };
  const fresh = await page.request.get("/classes", { headers: prefetch, maxRedirects: 0 });
  expect(fresh.headers()["content-security-policy"]).toContain("'nonce-");
  await context.addCookies([{ name: "lt_seen", value: await signedAgo("seen", 31), url: "http://localhost:3000" }]);
  const idle = await page.request.get("/classes", { headers: prefetch, maxRedirects: 0 });
  expect(idle.status()).toBe(307);
  expect(idle.headers()["location"]).toMatch(/\/login\?.*timeout=1/);
});

test("being signed out after 30 idle minutes clears unsent drafts too", async ({ page }) => {
  await page.clock.install();
  const m = await createMember();
  const { data: t } = await m.client.from("threads").insert({ title: `Idle draft ${Date.now()}`, body_md: "Q" }).select("id").single();
  await loginAs(page, m, `/discussions/${t!.id}`);
  await page.getByLabel("Your reply").click();
  await page.keyboard.type("Half a thought");
  const drafts = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("lt-draft:")));
  await expect.poll(drafts).toHaveLength(1);
  await page.clock.fastForward(31 * MIN);
  await expect(page).toHaveURL(/\/login\?.*timeout=1/);
  expect(await drafts()).toEqual([]);
});
