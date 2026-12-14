import { describe, expect, it } from "vitest";
import { batchKey } from "@/lib/batch-key";

describe("batchKey", () => {
  it("is the same for the same recipients in any order, so a retry is recognised", () => {
    expect(batchKey("class-7", ["b@x.y", "a@x.y"])).toBe(batchKey("class-7", ["a@x.y", "b@x.y"]));
  });
  it("changes with the recipients or the prefix", () => {
    const k = batchKey("class-7", ["a@x.y"]);
    expect(batchKey("class-7", ["a@x.y", "c@x.y"])).not.toBe(k);
    expect(batchKey("class-8", ["a@x.y"])).not.toBe(k);
    expect(k).toMatch(/^class-7-[0-9a-f]{24}$/);
  });
});
