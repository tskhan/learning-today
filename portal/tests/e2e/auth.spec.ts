import { expect, test } from "@playwright/test";
import { adminClient, clearSignupAttempts, createMember, loginAs } from "../helpers/members";
import { latestLinkTo } from "../helpers/mailpit";
import { clearOutbox, sentEmails } from "../helpers/outbox";
import { codeRequestKey } from "../../lib/signup-throttle";

/** What "Send a new code" answers for every email, so it never says who has an account. */
const NEW_CODE = "If that email is waiting to be confirmed, a new code is on its way";

/** The code (6 to 10 digits) from the latest confirmation email sent to `email`. */
async function confirmationCode(email: string): Promise<string> {
  await expect.poll(async () => (await sentEmails(email)).filter((m) => m.subject.includes("Confirm your email")).length, { timeout: 15_000 }).toBeGreaterThan(0);
  const mails = (await sentEmails(email)).filter((m) => m.subject.includes("Confirm your email"));
  return mails.at(-1)!.text.match(/\b(\d{6,10})\b/)![1];
}

test.beforeEach(async () => {
  await clearSignupAttempts();
  await clearOutbox();
});

function uniqueEmail() {
  return `e2e${Date.now()}${Math.floor(Math.random() * 1000)}@test.dev`;
}

async function fillSignup(page: import("@playwright/test").Page, email: string, code: string) {
  await page.goto("/signup");
  await page.getByLabel("Full name").fill("Bilal Ahmed");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Sunny-Karachi-7");
  await page.getByLabel("Confirm password").fill("Sunny-Karachi-7");
  await page.getByLabel("Join code").fill(code);
  await page.getByRole("button", { name: "Join the batch" }).click();
}

async function userExists(email: string) {
  const { data } = await adminClient().auth.admin.listUsers({ perPage: 1000 });
  return data.users.some((u) => u.email === email);
}

test("wrong join code is refused", async ({ page }) => {
  const email = uniqueEmail();
  await fillSignup(page, email, "nope");
  await expect(page.getByText("That join code isn't right.")).toBeVisible();
  expect(await userExists(email)).toBe(false);
});

test("right join code signs up and, once the emailed code is entered, lands on the dashboard", async ({ page }) => {
  const email = uniqueEmail();
  await fillSignup(page, email, "BATCH91-CHANGE-ME");
  await expect(page).toHaveURL(/\/verify-email/);
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.getByLabel("Confirmation code").fill(await confirmationCode(email));
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Welcome, Bilal", exact: true })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Portal" });
  await expect(nav.getByRole("link", { name: "Dashboard" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Classes" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Discussions" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Admin" })).toHaveCount(0);
});

test("an email that already has an account is refused", async ({ page }) => {
  const m = await createMember();
  await fillSignup(page, m.email, "batch91-change-me");
  await expect(page.getByText("There's already an account with that email.")).toBeVisible();
});

test("log out and log back in", async ({ page }) => {
  const m = await createMember({ name: "Sana Malik" });
  await loginAs(page, m);
  await expect(page).toHaveURL("/");
  await page.getByText("Sana").first().click();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);
  await loginAs(page, m);
  await expect(page).toHaveURL("/");
});

test("wrong password shows a clear error", async ({ page }) => {
  const m = await createMember();
  await page.goto("/login");
  await page.getByLabel("Email").fill(m.email);
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("Email or password is wrong.")).toBeVisible();
});

test("next param is honoured but never sends you off-site", async ({ page }) => {
  const m = await createMember();
  await loginAs(page, m, "/classes");
  await expect(page).toHaveURL("/classes");
  await page.context().clearCookies();
  await loginAs(page, m, "https://evil.dev");
  await expect(page).toHaveURL("/");
  await page.context().clearCookies();
  await loginAs(page, m, "//evil.dev");
  await expect(page).toHaveURL("/");
});

test("password reset by email", async ({ page }) => {
  const m = await createMember();
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL("/forgot-password");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill(m.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("If that email has an account, a reset link is on its way.")).toBeVisible();

  const link = await latestLinkTo(m.email, "/auth/confirm");
  await page.goto(link);
  await expect(page).toHaveURL(/\/reset-password/);
  await page.getByLabel("New password", { exact: true }).fill("Brand-New-Pass-7");
  await page.getByLabel("Confirm new password").fill("Brand-New-Pass-7");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL("/?reset=1");
  await expect(page.getByText("Your password has been changed.")).toBeVisible();

  await page.context().clearCookies();
  await loginAs(page, { email: m.email, password: "Brand-New-Pass-7" });
  await expect(page).toHaveURL("/");
});

test("an old or used reset link explains what to do", async ({ page }) => {
  await page.goto("/auth/confirm?token_hash=bogus&type=recovery&next=/reset-password");
  await expect(page).toHaveURL(/\/forgot-password\?expired=1/);
  await expect(page.getByText("That link has expired or was already used.")).toBeVisible();
});

test("removed member is locked out", async ({ page }) => {
  const m = await createMember();
  await loginAs(page, m);
  await adminClient().from("profiles").update({ status: "removed" }).eq("id", m.id);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login\?removed=1/);
  await expect(page.getByText("This account has been removed.")).toBeVisible();

  await page.getByLabel("Email").fill(m.email);
  await page.getByLabel("Password", { exact: true }).fill(m.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("This account has been removed.")).toBeVisible();
  await page.goto("/classes");
  await expect(page).toHaveURL(/\/login/);
});

test("admin sees the Admin link", async ({ page }) => {
  const admin = await createMember({ role: "admin" });
  await loginAs(page, admin);
  await expect(page.getByRole("navigation", { name: "Portal" }).getByRole("link", { name: "Admin" })).toBeVisible();
});

test("an unconfirmed account can't use the portal: it stays inactive until the email is confirmed", async ({ page }) => {
  const email = uniqueEmail();
  await fillSignup(page, email, "batch91-change-me");
  await expect(page).toHaveURL(/\/verify-email/);
  const { data } = await adminClient().auth.admin.listUsers({ perPage: 1000 });
  const user = data.users.find((u) => u.email === email)!;
  expect(user.email_confirmed_at ?? null).toBeNull();
  const { data: profile } = await adminClient().from("profiles").select("status").eq("id", user.id).single();
  expect(profile?.status).toBe("removed");
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
});

test("the link in the confirmation email confirms too", async ({ page }) => {
  const email = uniqueEmail();
  await fillSignup(page, email, "batch91-change-me");
  await expect.poll(async () => (await sentEmails(email)).length, { timeout: 15_000 }).toBe(1);
  const mail = (await sentEmails(email))[0];
  const link = mail.html.match(/href="([^"]*\/auth\/confirm[^"]*)"/)![1].replace(/&amp;/g, "&");
  await page.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Welcome, Bilal", exact: true })).toBeVisible();
});

test("a wrong code is refused, and a new code can be sent (but not twice in a minute)", async ({ page }) => {
  const email = uniqueEmail();
  await fillSignup(page, email, "batch91-change-me");
  await expect(page).toHaveURL(/\/verify-email/);
  const first = await confirmationCode(email);
  await page.getByLabel("Confirmation code").fill(first === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page.getByText("That code isn't right or has expired.")).toBeVisible();
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.getByText(NEW_CODE)).toBeVisible();
  expect((await sentEmails(email)).length).toBe(1);
});

test("logging in before confirming sends a new code and asks for it", async ({ page }) => {
  const email = uniqueEmail();
  await fillSignup(page, email, "batch91-change-me");
  await expect(page).toHaveURL(/\/verify-email/);
  await expect.poll(async () => (await sentEmails(email)).length, { timeout: 15_000 }).toBe(1);
  // allow the next code at once (the one-a-minute limit is checked in the previous test)
  const { data } = await adminClient().auth.admin.listUsers({ perPage: 1000 });
  const user = data.users.find((u) => u.email === email)!;
  await adminClient().auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, confirm_sent_at: null } });

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("wrong-password-9");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("Email or password is wrong.")).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill("Sunny-Karachi-7");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/verify-email/);
  await expect(page.getByText("Confirm your email first")).toBeVisible();
  await expect.poll(async () => (await sentEmails(email)).length, { timeout: 15_000 }).toBe(2);
  await page.getByLabel("Confirmation code").fill(await confirmationCode(email));
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page).toHaveURL("/");
});

test("a removed member can't re-activate their account through the confirmation page", async ({ page }) => {
  const m = await createMember({ status: "removed" });
  await page.goto(`/verify-email?email=${encodeURIComponent(m.email)}`);
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.getByText(NEW_CODE)).toBeVisible();
  expect(await sentEmails(m.email)).toHaveLength(0);
  const { data } = await adminClient().from("profiles").select("status").eq("id", m.id).single();
  expect(data?.status).toBe("removed");
});

test("Send a new code says the same for an email with no account", async ({ page }) => {
  const email = uniqueEmail();
  await page.goto(`/verify-email?email=${encodeURIComponent(email)}`);
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.getByText(NEW_CODE)).toBeVisible();
  expect(await sentEmails(email)).toHaveLength(0);
});

test("Send a new code pauses after 10 requests from one network, without pausing sign-up", async ({ page }) => {
  // The local server sees its visitor as one of these, depending on how it's reached.
  const addresses = ["unknown", "::1", "127.0.0.1", "::ffff:127.0.0.1"];
  await adminClient().from("signup_attempts").insert(addresses.flatMap((ip) => Array.from({ length: 10 }, () => ({ ip: codeRequestKey(ip) }))));
  await page.goto("/verify-email?email=someone%40test.dev");
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.getByText("Too many requests for a new code from your network.")).toBeVisible();
  await fillSignup(page, uniqueEmail(), "batch91-change-me");
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
});

test("resetting the password before confirming the email activates the new account", async ({ page }) => {
  const email = uniqueEmail();
  await fillSignup(page, email, "batch91-change-me");
  await expect(page).toHaveURL(/\/verify-email/);
  // Supabase sends one email per address per second (max_frequency in supabase/config.toml), and signing up
  // has just sent the confirmation code, so wait that out before asking for the reset link.
  await page.waitForTimeout(1100);
  await page.goto("/forgot-password");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await page.goto(await latestLinkTo(email, "/auth/confirm"));
  await expect(page).toHaveURL(/\/reset-password/);
  await page.getByLabel("New password", { exact: true }).fill("Brand-New-Pass-7");
  await page.getByLabel("Confirm new password").fill("Brand-New-Pass-7");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL("/?reset=1");
});

test("a removed member can't re-activate their account by resetting the password", async ({ page }) => {
  const m = await createMember();
  // Like a member who joined with the code, confirmed, and was then removed.
  await adminClient().auth.admin.updateUserById(m.id, { app_metadata: { joined_with_code: true, activated_at: new Date().toISOString() } });
  await adminClient().from("profiles").update({ status: "removed" }).eq("id", m.id);
  const { data } = await adminClient().auth.admin.generateLink({ type: "recovery", email: m.email });
  await page.goto(`/auth/confirm?token_hash=${data.properties!.hashed_token}&type=recovery`);
  await expect(page).toHaveURL(/\/reset-password/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
});

test("an address that doesn't exist shows the portal's own page", async ({ page }) => {
  const m = await createMember();
  await loginAs(page, m);
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Go to the dashboard" }).click();
  await expect(page).toHaveURL("/");
});
