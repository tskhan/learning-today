import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { ROOT } from "./helpers.mjs";

const looksLikeExport = (f) => /(^|\/)(_chat\.txt|WhatsApp Chat[^/]*\.(txt|zip))$/i.test(f) || /(^|\/)WhatsApp[^/]*\.zip$/i.test(f);

test("no WhatsApp chat export is committed (only the made-up test fixtures)", () => {
  const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
  const exports = tracked.filter((f) => looksLikeExport(f) && !f.startsWith("tools/gallery/test/fixtures/"));
  assert.deepEqual(exports, []);
});

test("git ignores files named like a WhatsApp export anywhere in the repo", () => {
  for (const f of ["_chat.txt", "WhatsApp Chat with Batch 91.txt", "WhatsApp Chat - Batch 91.zip", "data/gallery/_chat.txt"]) {
    let ignored = true;
    try { execFileSync("git", ["check-ignore", "-q", "--no-index", f], { cwd: ROOT }); } catch { ignored = false; }
    assert.ok(ignored, `${f} should be ignored`);
  }
});
