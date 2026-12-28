import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { adminClient } from "../helpers/members";
import { clearOutbox, failNextSend, sentEmails } from "../helpers/outbox";

const ROOT = path.resolve(__dirname, "../../..");
const OWNER = "owner@test.dev"; // CONTACT_TO in playwright.config.ts
const SITE = "https://learning-today.com";
const TYPES: Record<string, string> = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript" };

const clearAttempts = () => adminClient().from("signup_attempts").delete().like("ip", "contact:%");
test.beforeEach(async () => { await clearOutbox(); await clearAttempts(); });
test.afterAll(async () => { await clearAttempts(); });

/** Opens the real contact page at its real address, from this checkout, with the live portal address pointed at the test server. */
async function openContact(page: Page) {
  await page.route(/^https:\/\/(?!learning-today\.com|portal\.learning-today\.com)/, (r) => r.abort());
  await page.route(`${SITE}/**`, (r) => {
    const file = new URL(r.request().url()).pathname;
    const ext = path.extname(file);
    return TYPES[ext] ? r.fulfill({ contentType: TYPES[ext], body: readFileSync(path.join(ROOT, file)) }) : r.abort();
  });
  await page.route("https://portal.learning-today.com/api/contact", async (r) => {
    const headers = { ...r.request().headers(), origin: SITE };
    const res = await r.fetch({ url: "http://localhost:3000/api/contact", headers });
    await r.fulfill({ response: res });
  });
  await page.goto(`${SITE}/contact.html`);
}
async function fill(page: Page) {
  await page.getByLabel("Your name").fill("Sara Khan");
  await page.getByLabel("Your email").fill("sara@example.com");
  await page.getByLabel("Your message").fill("Salaam,\nplease fix my link.");
}
const send = (page: Page) => page.getByRole("button", { name: "Send message" }).click();

const post = (page: Page, over: Record<string, string> = {}, headers: Record<string, string> = { origin: SITE }) =>
  page.request.post("/api/contact", { headers, multipart: { name: "Sara", email: "sara@example.com", message: "Hi", ...over } });

for (const tag of ["", " @phone"]) {
  test(`a visitor sends a message and the owner gets it, ready to reply to${tag}`, async ({ page }) => {
    await openContact(page);
    await fill(page);
    await send(page);
    await expect(page.getByRole("status")).toContainText("Message sent");
    await expect(page.getByLabel("Your message")).toBeHidden();
    const mails = (await sentEmails(OWNER)) as Array<{ reply_to?: string[]; subject: string; text: string }>;
    expect(mails).toHaveLength(1);
    expect(mails[0].reply_to).toEqual(["sara@example.com"]);
    expect(mails[0].text).toContain("please fix my link.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("if sending fails the visitor is told, keeps the text and can try again", async ({ page }) => {
  await openContact(page);
  await fill(page);
  await failNextSend();
  await send(page);
  await expect(page.getByRole("alert")).toContainText("couldn't be sent");
  await expect(page.getByLabel("Your message")).toHaveValue("Salaam,\nplease fix my link.");
  await send(page);
  await expect(page.getByRole("status")).toContainText("Message sent");
  // The failed try was not counted.
  const { count } = await adminClient().from("signup_attempts").select("id", { count: "exact", head: true }).like("ip", "contact:%");
  expect(count).toBe(1);
});

test("with no connection the visitor is told and keeps the text", async ({ page }) => {
  await openContact(page);
  await page.route("https://portal.learning-today.com/api/contact", (r) => r.abort());
  await fill(page);
  await send(page);
  await expect(page.getByRole("alert")).toContainText("couldn't be sent");
  await expect(page.getByLabel("Your name")).toHaveValue("Sara Khan");
});

test("a sixth message in an hour from one address is refused, others still get through", async ({ page }) => {
  const from = (ip: string) => post(page, {}, { origin: SITE, "x-forwarded-for": ip });
  for (let i = 0; i < 5; i++) expect((await from("203.0.113.5")).status()).toBe(200);
  const sixth = await from("203.0.113.5");
  expect(sixth.status()).toBe(429);
  expect(sixth.headers()["access-control-allow-origin"]).toBe(SITE);
  expect((await from("203.0.113.6")).status()).toBe(200);
  expect(await sentEmails(OWNER)).toHaveLength(6);
});

test("after 20 messages in a day everyone is refused", async ({ page }) => {
  await adminClient().from("signup_attempts").insert(Array.from({ length: 20 }, (_, i) => ({ ip: `contact:198.51.100.${i}` })));
  expect((await post(page)).status()).toBe(429);
  expect(await sentEmails(OWNER)).toHaveLength(0);
});

test("bad fields, the trap, other sites and oversized posts send nothing", async ({ page }) => {
  const bad = await post(page, { email: "nope" });
  expect(bad.status()).toBe(400);
  expect(await bad.json()).toMatchObject({ field: "email" });
  expect((await post(page, { leave_empty: "spam" })).status()).toBe(400);
  expect((await post(page, {}, { origin: "https://evil.example" })).status()).toBe(403);
  expect((await post(page, { message: "a".repeat(100_000) })).status()).toBe(413);
  expect((await page.request.post("/api/contact", { headers: { origin: SITE, "content-type": "text/plain" }, data: "x" })).status()).toBe(400);
  expect(await sentEmails()).toHaveLength(0);
});
