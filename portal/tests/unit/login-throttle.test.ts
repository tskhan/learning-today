import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { emailHash, LOGIN_LIMIT, tooManyFailedLogins } from "@/lib/login-throttle";

/** A stand-in for the secret-key client: answers count queries with the given counts, in order. */
function fakeAdmin(answers: Array<{ count: number | null; error?: { message: string } | null }>) {
  const calls: Array<Array<[string, unknown]>> = [];
  const from = vi.fn(() => {
    const filters: Array<[string, unknown]> = [];
    calls.push(filters);
    const answer = answers[calls.length - 1];
    const query = {
      select: () => query,
      eq: (col: string, value: unknown) => (filters.push([col, value]), query),
      gt: (col: string, value: unknown) => (filters.push([col, value]), query),
      then: (resolve: (v: unknown) => unknown) => resolve({ count: answer.count, error: answer.error ?? null }),
    };
    return query;
  });
  return { admin: { from } as unknown as SupabaseClient, calls };
}

describe("emailHash", () => {
  it("never stores the address itself, and ignores case and spaces", () => {
    const h = emailHash(" Student@Example.com ");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toContain("student");
    expect(h).toBe(emailHash("student@example.com"));
  });
});

describe("tooManyFailedLogins", () => {
  it("allows a few typos but not a guessing run", () => {
    expect(LOGIN_LIMIT.perAccount).toBeGreaterThanOrEqual(5);
    expect(LOGIN_LIMIT.perAccount).toBeLessThanOrEqual(20);
    expect(LOGIN_LIMIT.perNetwork).toBeGreaterThan(LOGIN_LIMIT.perAccount);
  });

  it("pauses one account from one address after the per-account limit", async () => {
    const { admin, calls } = fakeAdmin([{ count: LOGIN_LIMIT.perAccount }, { count: LOGIN_LIMIT.perAccount }]);
    expect(await tooManyFailedLogins(admin, "203.0.113.7", "a@b.co")).toBe(true);
    expect(calls[0]).toContainEqual(["email_hash", emailHash("a@b.co")]);
    expect(calls[0]).toContainEqual(["ip", "203.0.113.7"]);
    expect(calls[1].some(([col]) => col === "email_hash")).toBe(false);
  });

  it("pauses an address trying many accounts after the per-network limit", async () => {
    const { admin } = fakeAdmin([{ count: 1 }, { count: LOGIN_LIMIT.perNetwork }]);
    expect(await tooManyFailedLogins(admin, "203.0.113.7", "a@b.co")).toBe(true);
  });

  it("lets people log in below both limits", async () => {
    const { admin } = fakeAdmin([{ count: LOGIN_LIMIT.perAccount - 1 }, { count: LOGIN_LIMIT.perNetwork - 1 }]);
    expect(await tooManyFailedLogins(admin, "203.0.113.7", "a@b.co")).toBe(false);
  });

  it("never locks everyone out when the check itself fails", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const { admin } = fakeAdmin([{ count: null, error: { message: "relation does not exist" } }, { count: 999 }]);
    expect(await tooManyFailedLogins(admin, "203.0.113.7", "a@b.co")).toBe(false);
    quiet.mockRestore();
  });
});
