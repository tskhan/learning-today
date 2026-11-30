import { describe, expect, it } from "vitest";
import { findMentions, matchNames, mentionQuery } from "@/lib/mentions";

const NAMES = ["Hina Helper", "Hina Hassan", "Ali Khan", "Ali", "Zara Qureshi"];

describe("mentionQuery: what's being typed after @", () => {
  it("finds the words after an @ at the cursor", () => {
    expect(mentionQuery("Ask @Hin")).toBe("Hin");
    expect(mentionQuery("@Hina H")).toBe("Hina H");
    expect(mentionQuery("Ask @")).toBe("");
  });
  it("ignores emails, finished lines and long runs", () => {
    expect(mentionQuery("mail me at sara@example")).toBeNull();
    expect(mentionQuery("no at sign here")).toBeNull();
    expect(mentionQuery("@Hina\nnext line")).toBeNull();
    expect(mentionQuery(`@${"x".repeat(45)}`)).toBeNull();
  });
});

describe("matchNames: suggestions", () => {
  it("matches names that start with the query (or any word in them), case-insensitively", () => {
    expect(matchNames("hina h", NAMES)).toEqual(["Hina Helper", "Hina Hassan"]);
    expect(matchNames("khan", NAMES)).toEqual(["Ali Khan"]);
    expect(matchNames("", NAMES).length).toBe(5);
    expect(matchNames("zzz", NAMES)).toEqual([]);
  });
  it("lists each name once, at most six, names starting with the query first", () => {
    expect(matchNames("a", ["Bilal Ahmed", "Ali Khan", "Ali Khan", "Amna"])).toEqual(["Ali Khan", "Amna", "Bilal Ahmed"]);
    expect(matchNames("", Array.from({ length: 10 }, (_, i) => `Name ${i}`)).length).toBe(6);
  });
});

describe("findMentions: who a message names", () => {
  it("finds @Full Name, preferring the longest name, and not inside other words", () => {
    expect(findMentions("Ask @Ali Khan and @Zara Qureshi.", NAMES).sort()).toEqual(["Ali Khan", "Zara Qureshi"]);
    expect(findMentions("Thanks @ali!", NAMES)).toEqual(["Ali"]);
    expect(findMentions("@Hina Helpers is not a name", NAMES)).toEqual([]);
    expect(findMentions("email sara@Ali Khan.com", NAMES)).toEqual([]);
    expect(findMentions("no mentions", NAMES)).toEqual([]);
  });
});
