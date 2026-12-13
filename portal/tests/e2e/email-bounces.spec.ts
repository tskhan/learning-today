import { createHmac, randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { adminClient, createMember, loginAs } from "../helpers/members";

/** The same secret playwright.config.ts gives the dev server. */
const KEY = Buffer.from("whsec_dGVzdC13ZWJob29rLXNlY3JldC0xMjM0NTY=".slice(6), "base64");

/** Sends a webhook the way Resend (Svix) signs it. */
function sendEvent(request: APIRequestContext, event: unknown, opts: { key?: Buffer; ts?: number } = {}) {
  const body = JSON.stringify(event);
  const id = `msg_${randomUUID()}`;
  const ts = opts.ts ?? Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", opts.key ?? KEY).update(`${id}.${ts}.${body}`).digest("base64");
  return request.post("/api/resend/webhook", {
    data: body,
    headers: { "content-type": "application/json", "svix-id": id, "svix-timestamp": String(ts), "svix-signature": `v1,${sig}` },
  });
}
const bounced = (to: string, type = "Permanent") => ({
  type: "email.bounced",
  created_at: new Date().toISOString(),
  data: { email_id: randomUUID(), from: "Batch 91 Portal <no-reply@learning-today.com>", to: [to], subject: "Batch 91: 6 classes to review", bounce: { type, subType: "General", message: "Mailbox does not exist." } },
});
const switches = async (id: string) =>
  (await adminClient().from("profiles").select("email_new_classes, email_replies, email_reminders").eq("id", id).single()).data;

test("a permanent bounce turns the member's emails off; admins and the member see why", async ({ page, request }) => {
  const name = `Bouncy ${Date.now()}`;
  const m = await createMember({ name });
  const res = await sendEvent(request, bounced(m.email.toUpperCase()));
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ applied: 1 });
  expect(await switches(m.id)).toEqual({ email_new_classes: false, email_replies: false, email_reminders: false });

  await loginAs(page, m, "/profile");
  await expect(page.getByText(`Emails to ${m.email} can't be delivered`)).toBeVisible();
  // The switches stay off until an admin changes the address.
  await expect(page.getByLabel("Email me when a new class guide is posted")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Save email settings" })).toHaveCount(0);

  const admin = await createMember({ role: "admin" });
  await page.context().clearCookies();
  await loginAs(page, admin, "/admin/members");
  await expect(page.getByRole("row", { name: new RegExp(name) }).getByText("Email bounced")).toBeVisible();
});

test("a spam complaint turns emails off too, until the member turns some back on", async ({ page, request }) => {
  const m = await createMember();
  const res = await sendEvent(request, { type: "email.complained", created_at: new Date().toISOString(), data: { to: [m.email] } });
  expect(await res.json()).toEqual({ applied: 1 });
  expect(await switches(m.id)).toEqual({ email_new_classes: false, email_replies: false, email_reminders: false });
  const { data } = await adminClient().from("email_problems").select("kind").eq("user_id", m.id).single();
  expect(data!.kind).toBe("complained");

  await loginAs(page, m, "/profile");
  await expect(page.getByText("You marked a portal email as spam")).toBeVisible();
  await page.getByLabel("Email me when someone replies to me, quotes me or mentions me").check();
  await page.getByRole("button", { name: "Save email settings" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  expect((await switches(m.id))!.email_replies).toBe(true);
  expect((await adminClient().from("email_problems").select("kind").eq("user_id", m.id).maybeSingle()).data).toBeNull();
  await page.reload();
  await expect(page.getByText("You marked a portal email as spam")).toHaveCount(0);
});

test("temporary bounces, other events and unknown addresses change nothing", async ({ request }) => {
  const m = await createMember();
  expect(await (await sendEvent(request, bounced(m.email, "Temporary"))).json()).toEqual({ ignored: true });
  expect(await (await sendEvent(request, { type: "email.delivered", data: { to: [m.email] } })).json()).toEqual({ ignored: true });
  expect(await (await sendEvent(request, bounced("nobody-here@test.dev"))).json()).toEqual({ applied: 0 });
  expect(await switches(m.id)).toEqual({ email_new_classes: true, email_replies: true, email_reminders: true });
});

test("unsigned, wrongly signed or replayed calls are refused", async ({ request }) => {
  const m = await createMember();
  expect((await request.post("/api/resend/webhook", { data: bounced(m.email) })).status()).toBe(401);
  expect((await sendEvent(request, bounced(m.email), { key: Buffer.from("not-the-right-key-at-all") })).status()).toBe(401);
  expect((await sendEvent(request, bounced(m.email), { ts: Math.floor(Date.now() / 1000) - 3600 })).status()).toBe(401);
  expect(await switches(m.id)).toEqual({ email_new_classes: true, email_replies: true, email_reminders: true });
});

test("a spam report after a bounce leaves the bounce recorded, so emails stay off", async ({ request }) => {
  const m = await createMember();
  expect(await (await sendEvent(request, bounced(m.email))).json()).toEqual({ applied: 1 });
  const res = await sendEvent(request, { type: "email.complained", created_at: new Date().toISOString(), data: { to: [m.email] } });
  expect(await res.json()).toEqual({ applied: 1 });
  const { data } = await adminClient().from("email_problems").select("kind").eq("user_id", m.id).single();
  expect(data!.kind).toBe("bounced");
});
