import { describe, expect, it } from "vitest";
import { codeRequestKey, ipFromHeaders, JOIN_CODE_LIMIT, resetRequestKey, verifyCodeKey } from "@/lib/signup-throttle";

const h = (values: Record<string, string>) => new Headers(values);

describe("ipFromHeaders", () => {
  it("uses the first x-forwarded-for entry (the visitor, on Vercel)", () => {
    expect(ipFromHeaders(h({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
  });
  it("prefers Vercel's own header, and clamps the length", () => {
    expect(ipFromHeaders(h({ "x-vercel-forwarded-for": "192.0.2.9", "x-forwarded-for": "203.0.113.7" }))).toBe("192.0.2.9");
    expect(ipFromHeaders(h({ "x-forwarded-for": "a".repeat(500) }))).toHaveLength(64);
  });
  it("keeps the three request kinds apart from wrong join codes", () => {
    const keys = [codeRequestKey("1.2.3.4"), resetRequestKey("1.2.3.4"), verifyCodeKey("1.2.3.4"), "1.2.3.4"];
    expect(new Set(keys).size).toBe(4);
  });
  it("falls back to x-real-ip, then to 'unknown'", () => {
    expect(ipFromHeaders(h({ "x-real-ip": "198.51.100.4" }))).toBe("198.51.100.4");
    expect(ipFromHeaders(h({}))).toBe("unknown");
  });
  it("allows a few typos but not a guessing run", () => {
    expect(JOIN_CODE_LIMIT.attempts).toBeGreaterThanOrEqual(5);
    expect(JOIN_CODE_LIMIT.attempts).toBeLessThanOrEqual(20);
  });
});
