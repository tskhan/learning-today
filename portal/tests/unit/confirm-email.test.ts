import { describe, expect, it } from "vitest";
import { buildConfirmEmail, CONFIRM_RESEND_SECONDS, canSendAnotherCode } from "@/lib/confirm-email";

describe("buildConfirmEmail", () => {
  const mail = buildConfirmEmail({ name: "Sana <b>Malik</b>", code: "123456", link: "https://portal.example/auth/confirm?token_hash=abc&type=email" });
  it("puts the code in the subject line's email, the text and the HTML", () => {
    expect(mail.subject).toBe("Confirm your email for the Batch 91 Portal");
    expect(mail.text).toContain("123456");
    expect(mail.html).toContain("123456");
  });
  it("links to the confirmation page, escaped for HTML", () => {
    expect(mail.text).toContain("https://portal.example/auth/confirm?token_hash=abc&type=email");
    expect(mail.html).toContain('href="https://portal.example/auth/confirm?token_hash=abc&amp;type=email"');
  });
  it("greets by name without letting the name inject HTML", () => {
    expect(mail.html).toContain("Sana &lt;b&gt;Malik&lt;/b&gt;");
    expect(mail.html).not.toContain("<b>Malik</b>");
  });
  it("says the code expires and what to do if you didn't join", () => {
    expect(mail.text).toMatch(/hour/);
    expect(mail.text).toMatch(/didn't/);
  });
});

describe("canSendAnotherCode", () => {
  it("allows one code a minute", () => {
    const now = Date.parse("2026-11-29T10:00:00Z");
    expect(CONFIRM_RESEND_SECONDS).toBe(60);
    expect(canSendAnotherCode(undefined, now)).toBe(true);
    expect(canSendAnotherCode(null, now)).toBe(true);
    expect(canSendAnotherCode("2026-11-29T09:59:30Z", now)).toBe(false);
    expect(canSendAnotherCode("2026-11-29T09:58:59Z", now)).toBe(true);
  });
});

describe("isConfirmationCode", () => {
  it("accepts the code Supabase sends, 6 to 10 digits (projects can set 8), with spaces ignored", async () => {
    const { isConfirmationCode } = await import("@/lib/confirm-email");
    expect(isConfirmationCode("123456")).toBe(true);
    expect(isConfirmationCode("12345678")).toBe(true);
    expect(isConfirmationCode("1234 5678")).toBe(true);
    expect(isConfirmationCode("12345")).toBe(false);
    expect(isConfirmationCode("12345678901")).toBe(false);
    expect(isConfirmationCode("12ab56")).toBe(false);
  });
});
