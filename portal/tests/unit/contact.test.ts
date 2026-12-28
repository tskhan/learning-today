import { describe, expect, it } from "vitest";
import { buildContactEmail, readContact, TRAP_FIELD } from "@/lib/contact";

const form = (over: Record<string, string> = {}) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ name: "Sara Khan", email: "sara@example.com", message: "Hello there", ...over })) fd.set(k, v);
  return fd;
};

describe("readContact", () => {
  it("returns the trimmed fields", () => {
    expect(readContact(form({ name: "  Sara Khan ", email: " sara@example.com " }))).toEqual({
      ok: true, message: { name: "Sara Khan", email: "sara@example.com", body: "Hello there" },
    });
  });

  it("puts a name with line breaks on one line, so it can't add email headers", () => {
    const r = readContact(form({ name: "Sara\r\nBcc: x@example.com" }));
    expect(r.ok && r.message.name).toBe("Sara Bcc: x@example.com");
  });

  it("accepts a 5,000-character message whose line breaks arrive as CRLF", () => {
    const typed = "a\n".repeat(2499) + "ab";
    expect(readContact(form({ message: typed.replace(/\n/g, "\r\n") })).ok).toBe(true);
    expect(readContact(form({ message: "a".repeat(5001) })).ok).toBe(false);
  });

  it.each(["", "sara", "a@example.com,b@example.com", "Sara <sara@example.com>", "a<b@example.com", "a;b@example.com"])("refuses the address %j", (email) => {
    expect(readContact(form({ email }))).toMatchObject({ ok: false, field: "email" });
  });

  it("names the field that is missing or too long", () => {
    expect(readContact(form({ name: " " }))).toMatchObject({ ok: false, field: "name" });
    expect(readContact(form({ name: "a".repeat(81) }))).toMatchObject({ ok: false, field: "name" });
    expect(readContact(form({ message: "  " }))).toMatchObject({ ok: false, field: "message" });
  });

  it("refuses a form whose hidden trap was filled in", () => {
    expect(readContact(form({ [TRAP_FIELD]: "spam" })).ok).toBe(false);
  });
});

it("the email replies to the visitor and says who wrote", () => {
  const mail = buildContactEmail({ name: "Sara Khan", email: "sara@example.com", body: "Hello there" }, "owner@test.dev");
  expect(mail.to).toEqual(["owner@test.dev"]);
  expect(mail.reply_to).toEqual(["sara@example.com"]);
  expect(mail.subject).toBe("Message from Sara Khan (learning-today.com)");
  expect(mail.text).toContain("Hello there");
  expect(mail.text).toContain("sara@example.com");
});
