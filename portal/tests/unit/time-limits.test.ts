import { afterEach, describe, expect, it } from "vitest";
import { sameText, signTime, readSignedTime } from "@/lib/signed-time";
import { FORM_LIMIT_MS, formTokenExpired } from "@/lib/form-limit-core";
import { IDLE_LIMIT_MS, idleExpired, previousTimeKey, timeKey } from "@/lib/session-idle";

const KEY = "test-secret";
const NOW = Date.parse("2026-11-29T10:00:00Z");

describe("signed times", () => {
  it("round-trips a time and refuses edited or foreign tokens", async () => {
    const t = await signTime(NOW, KEY);
    expect(await readSignedTime(t, KEY)).toBe(NOW);
    expect(await readSignedTime(t.replace(/^\d+/, String(NOW + 60_000)), KEY)).toBeNull();
    expect(await readSignedTime(t, "other-key")).toBeNull();
    expect(await readSignedTime("", KEY)).toBeNull();
    expect(await readSignedTime("nonsense", KEY)).toBeNull();
  });
});

describe("sign-in forms time out after 10 minutes", () => {
  it("allows up to 10 minutes and refuses later, missing or tampered tokens", async () => {
    expect(FORM_LIMIT_MS).toBe(10 * 60_000);
    const t = await signTime(NOW, KEY);
    expect(await formTokenExpired(t, KEY, NOW + 9 * 60_000)).toBe(false);
    expect(await formTokenExpired(t, KEY, NOW + 10 * 60_000 + 1)).toBe(true);
    expect(await formTokenExpired(null, KEY, NOW)).toBe(true);
    expect(await formTokenExpired(t + "x", KEY, NOW)).toBe(true);
  });
});

describe("signed-in members time out after 30 minutes idle", () => {
  it("expires unless a valid cookie says they were here in the last 30 minutes", async () => {
    expect(IDLE_LIMIT_MS).toBe(30 * 60_000);
    const seen = await signTime(NOW, KEY);
    expect(await idleExpired(seen, KEY, NOW + 29 * 60_000)).toBe(false);
    expect(await idleExpired(seen, KEY, NOW + 30 * 60_000 + 1)).toBe(true);
    // The browser drops the cookie after a day, so a missing one means a long absence.
    expect(await idleExpired(undefined, KEY, NOW)).toBe(true);
    expect(await idleExpired("garbage", KEY, NOW)).toBe(true);
  });
});

describe("comparing secrets", () => {
  it("matches only identical text, whatever the lengths", () => {
    expect(sameText("Bearer abc", "Bearer abc")).toBe(true);
    expect(sameText("Bearer abc", "Bearer abd")).toBe(false);
    expect(sameText("Bearer abc", "Bearer ab")).toBe(false);
    expect(sameText("", "x")).toBe(false);
    expect(sameText("", "")).toBe(true);
  });
});

describe("signing keys", () => {
  const saved = { app: process.env.APP_SIGNING_SECRET, supabase: process.env.SUPABASE_SECRET_KEY };
  afterEach(() => {
    process.env.APP_SIGNING_SECRET = saved.app ?? "";
    process.env.SUPABASE_SECRET_KEY = saved.supabase ?? "";
  });
  it("use APP_SIGNING_SECRET when set, and keep the Supabase-derived key for old links", () => {
    process.env.SUPABASE_SECRET_KEY = "sb";
    process.env.APP_SIGNING_SECRET = "";
    expect(timeKey("unsubscribe")).toBe("unsubscribe:sb");
    expect(previousTimeKey("unsubscribe")).toBeNull();
    process.env.APP_SIGNING_SECRET = "app";
    expect(timeKey("unsubscribe")).toBe("unsubscribe:app");
    expect(previousTimeKey("unsubscribe")).toBe("unsubscribe:sb");
  });
});
