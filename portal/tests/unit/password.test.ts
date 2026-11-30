import { describe, expect, it } from "vitest";
import { isStrongPassword, passwordRules, passwordStrength } from "@/lib/password";

describe("password strength", () => {
  it("is strong only when every rule is met", () => {
    expect(passwordStrength("Sunny-Karachi-7")).toBe("strong");
    expect(passwordStrength("Tea at 4 o'clock")).toBe("strong");
    expect(isStrongPassword("Sunny-Karachi-7")).toBe(true);
  });

  it("is average when most rules are met, and weak otherwise", () => {
    expect(passwordStrength("sunny-karachi-7")).toBe("average"); // no uppercase
    expect(passwordStrength("Sunny-7")).toBe("average"); // too short
    expect(passwordStrength("sunnyday")).toBe("weak");
    expect(passwordStrength("12345")).toBe("weak");
    expect(passwordStrength("")).toBe("empty");
  });

  it("refuses common words, repeats and runs even when everything else is there", () => {
    for (const p of ["Password-2026!", "MyBatch91-pass!", "Zaaaa-Strong-7", "Strong-1234-Go", "Strong-dcba-7Go"]) {
      expect(isStrongPassword(p), p).toBe(false);
      expect(passwordStrength(p), p).toBe("average");
    }
  });

  it("lists which rules are met, for the checklist under the box", () => {
    const rules = passwordRules("abcd");
    expect(rules.map((r) => r.key)).toEqual(["length", "lower", "upper", "number", "symbol", "common"]);
    expect(rules.filter((r) => r.met).map((r) => r.key)).toEqual(["lower"]); // "abcd" is a run
  });

  it("counts letters and numbers from any language", () => {
    expect(isStrongPassword("Ünïcode-Straße-9")).toBe(true);
  });
});
