import { expect, test } from "@playwright/test";
import { adminClient, createClassFixture, createMember } from "../helpers/members";
import { clearOutbox, sentEmails } from "../helpers/outbox";

const CRON = { authorization: "Bearer test-cron-secret" };
/** Runs the twice-weekly job as if it were `days` from now (the dev server allows a test clock). */
const runReminders = (request: import("@playwright/test").APIRequestContext, days = 3) =>
  request.get("/api/cron/reminders", { headers: { ...CRON, "x-test-now": new Date(Date.now() + days * 86_400_000).toISOString() } });

test.beforeEach(async () => {
  await clearOutbox();
});

test("the reminder job refuses callers without the secret", async ({ request }) => {
  expect((await request.get("/api/cron/reminders")).status()).toBe(401);
  expect((await request.get("/api/cron/reminders", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
});

test("a student away for over two days is emailed what's left, once, and can unsubscribe from the email", async ({ page, request }) => {
  const m = await createMember({ name: "Rida Reminder" });
  const reviewed = await createClassFixture({ title: `Seen ${Date.now()}` });
  const todo = await createClassFixture({ title: `Unseen ${Date.now()}`, homework: [{ title: "Write a prompt", deadline: new Date(Date.now() + 7 * 86_400_000).toISOString() }] });
  expect((await m.client.from("class_reviews").insert({ user_id: m.id, class_id: reviewed.classId })).error).toBeNull();

  // Not away long enough yet: nothing.
  expect((await runReminders(request, 1)).ok()).toBe(true);
  expect(await sentEmails(m.email)).toHaveLength(0);

  const res = await runReminders(request, 3);
  expect(res.ok()).toBe(true);
  const [mail, ...rest] = await sentEmails(m.email);
  expect(rest).toHaveLength(0);
  expect(mail.subject).toMatch(/^Batch 91: \d+ class(es)? to review, \d+ homework to do$/);
  expect(mail.text).toContain("Hi Rida");
  expect(mail.text).toContain(`Class ${todo.number}: Unseen`);
  expect(mail.text).toContain(`Class ${todo.number}: Write a prompt (due `);
  expect(mail.text).toMatch(new RegExp(`Reviewed\\n- .*Class ${reviewed.number}`));
  expect(mail.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
  expect(mail.headers?.["List-Unsubscribe"]).toMatch(/^<http:\/\/localhost:3000\/api\/unsubscribe\?t=.+>$/);

  // Running again (a retry, or the next day) doesn't email again.
  await runReminders(request, 3.2);
  expect(await sentEmails(m.email)).toHaveLength(1);

  // The link in the email asks first; opening it alone changes nothing.
  const link = /Stop these emails: (\S+)/.exec(mail.text)![1];
  await page.goto(link.replace("http://localhost:3000", ""));
  await expect(page.getByRole("heading", { name: "Stop reminder emails?" })).toBeVisible();
  let { data } = await adminClient().from("profiles").select("email_reminders").eq("id", m.id).single();
  expect(data!.email_reminders).toBe(true);
  await page.getByRole("button", { name: "Unsubscribe from reminders" }).click();
  await expect(page.getByRole("heading", { name: "You're unsubscribed" })).toBeVisible();
  ({ data } = await adminClient().from("profiles").select("email_reminders").eq("id", m.id).single());
  expect(data!.email_reminders).toBe(false);

  // Unsubscribed: the next week's run leaves them out.
  await runReminders(request, 7);
  expect(await sentEmails(m.email)).toHaveLength(1);
});

test("mail apps' one-click unsubscribe works, and edited links are refused", async ({ page, request }) => {
  const m = await createMember();
  await createClassFixture();
  await runReminders(request, 3);
  const [mail] = await sentEmails(m.email);
  const oneClick = /^<(.+)>$/.exec(mail.headers!["List-Unsubscribe"])![1].replace("http://localhost:3000", "");

  const tampered = oneClick.replace(/t=[^.]+/, "t=11111111-2222-4333-8444-555555555555");
  expect((await request.post(tampered, { form: { "List-Unsubscribe": "One-Click" } })).status()).toBe(400);
  await page.goto(tampered.replace("/api/unsubscribe", "/unsubscribe"));
  await expect(page.getByRole("heading", { name: "Link not recognised" })).toBeVisible();

  expect((await request.post(oneClick, { form: { "List-Unsubscribe": "One-Click" } })).status()).toBe(200);
  const { data } = await adminClient().from("profiles").select("email_reminders").eq("id", m.id).single();
  expect(data!.email_reminders).toBe(false);
});

test("reminder emails can be turned off and on in Profile", async ({ page }) => {
  const m = await createMember();
  const { loginAs } = await import("../helpers/members");
  await loginAs(page, m, "/profile");
  const box = page.getByLabel(/Remind me of classes and homework I have left/);
  await expect(box).toBeChecked();
  await box.uncheck();
  await page.getByRole("button", { name: "Save email settings" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  const { data } = await adminClient().from("profiles").select("email_reminders").eq("id", m.id).single();
  expect(data!.email_reminders).toBe(false);
});
