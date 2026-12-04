import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { emailProblemFrom, verifyResendWebhook } from "@/lib/resend-webhook";

const KEY = Buffer.from("a-test-key-of-some-length-123456");
const SECRET = `whsec_${KEY.toString("base64")}`;
const NOW = 1_796_400_000;
/** Signed independently with Node's crypto, the way Svix documents it. */
const sign = (id: string, ts: number, body: string, key = KEY) =>
  `v1,${createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64")}`;

describe("Resend webhook signature", () => {
  const body = '{"type":"email.bounced"}';

  it("accepts a correct signature on a recent timestamp", async () => {
    expect(await verifyResendWebhook(body, { id: "msg_1", timestamp: String(NOW), signature: sign("msg_1", NOW, body) }, SECRET, NOW)).toBe(true);
  });

  it("accepts it among several signatures (Svix sends one per active secret)", async () => {
    const header = `v1,bm90LXRoaXMtb25l ${sign("msg_1", NOW, body)}`;
    expect(await verifyResendWebhook(body, { id: "msg_1", timestamp: String(NOW), signature: header }, SECRET, NOW)).toBe(true);
  });

  it("refuses a changed body, another id, another key, an old timestamp or missing headers", async () => {
    const good = sign("msg_1", NOW, body);
    expect(await verifyResendWebhook(`${body} `, { id: "msg_1", timestamp: String(NOW), signature: good }, SECRET, NOW)).toBe(false);
    expect(await verifyResendWebhook(body, { id: "msg_2", timestamp: String(NOW), signature: good }, SECRET, NOW)).toBe(false);
    const other = sign("msg_1", NOW, body, Buffer.from("another-key-entirely-0000000000"));
    expect(await verifyResendWebhook(body, { id: "msg_1", timestamp: String(NOW), signature: other }, SECRET, NOW)).toBe(false);
    const old = NOW - 600;
    expect(await verifyResendWebhook(body, { id: "msg_1", timestamp: String(old), signature: sign("msg_1", old, body) }, SECRET, NOW)).toBe(false);
    expect(await verifyResendWebhook(body, { id: null, timestamp: String(NOW), signature: good }, SECRET, NOW)).toBe(false);
    expect(await verifyResendWebhook(body, { id: "msg_1", timestamp: "soon", signature: good }, SECRET, NOW)).toBe(false);
    expect(await verifyResendWebhook(body, { id: "msg_1", timestamp: String(NOW), signature: "v2,abc" }, SECRET, NOW)).toBe(false);
  });
});

describe("what a Resend event means", () => {
  it("a permanent bounce stops emails to that address, with the reason", () => {
    expect(emailProblemFrom({
      type: "email.bounced",
      data: { to: ["Misbah <Misbah@Example.com>"], bounce: { type: "Permanent", subType: "General", message: "Mailbox does not exist.", diagnosticCode: ["smtp; 550 5.1.1 user unknown"] } },
    })).toEqual({ kind: "bounced", addresses: ["misbah@example.com"], detail: "Mailbox does not exist. smtp; 550 5.1.1 user unknown" });
  });

  it("a spam complaint stops emails too", () => {
    expect(emailProblemFrom({ type: "email.complained", data: { to: ["a@b.co"] } })).toEqual({ kind: "complained", addresses: ["a@b.co"], detail: "Marked a portal email as spam" });
  });

  it("a temporary bounce, a delivery or junk changes nothing", () => {
    expect(emailProblemFrom({ type: "email.bounced", data: { to: ["a@b.co"], bounce: { type: "Temporary" } } })).toBeNull();
    expect(emailProblemFrom({ type: "email.delivered", data: { to: ["a@b.co"] } })).toBeNull();
    expect(emailProblemFrom({ type: "email.bounced", data: {} })).toBeNull();
    expect(emailProblemFrom(null)).toBeNull();
    expect(emailProblemFrom("nope")).toBeNull();
  });
});
