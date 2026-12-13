import { afterEach, describe, expect, it } from "vitest";
import { positiveInt } from "@/lib/ids";
import { siteUrl } from "@/lib/site-url";

describe("positiveInt", () => {
  it("takes whole numbers above zero and nothing else", () => {
    expect(positiveInt("42")).toBe(42);
    expect(positiveInt(" 7 ")).toBe(7);
    for (const bad of ["", "0", "-3", "1.5", "abc", "1e3", "NaN", null, undefined, "9".repeat(20)]) expect(positiveInt(bad)).toBeNull();
  });
});

describe("siteUrl", () => {
  const saved = process.env.NEXT_PUBLIC_SITE_URL;
  afterEach(() => {
    process.env.NEXT_PUBLIC_SITE_URL = saved;
  });
  it("falls back to the live portal, never 'undefined'", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    expect(siteUrl()).toBe("https://portal.learning-today.com");
    process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000/";
    expect(siteUrl()).toBe("http://localhost:3000");
  });
});
