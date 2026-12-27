import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync, existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { guardRequests, isPrivateAddress, isPublicUrl, measureSite } from "../measure.mjs";

const SITES = new URL("./fixtures/sites/", import.meta.url);
const TYPES = { ".html": "text/html", ".svg": "image/svg+xml" };
let server, base, closedUrl, browser;
let secretHits = 0;
const shotsDir = mkdtempSync(path.join(tmpdir(), "gallery-shots-"));

before(async () => {
  server = http.createServer((req, res) => {
    const [, site, rest] = req.url.split("?")[0].split("/");
    const file = rest || "index.html";
    const p = new URL(`${site}/${file}`, SITES);
    if (site === "ownapp") { res.writeHead(302, { location: "/ownlogin/" }); res.end(); return; }
    if (site === "redirect") { res.writeHead(302, { location: `http://localhost:${server.address().port}/login/` }); res.end(); return; }
    if (site === "hang" && file === "never.png") return; // never answers
    // A page that pulls in pictures and a frame from this machine, and one that redirects there.
    if (site === "leaky") {
      const inner = `http://localhost:${server.address().port}/secret/`;
      res.writeHead(200, { "content-type": "text/html" });
      res.end(`<!doctype html><title>Leaky</title><h1>Leaky</h1><img src="${inner}a.png" alt=""><iframe src="${inner}frame"></iframe>`);
      return;
    }
    if (site === "secret") { secretHits += 1; res.writeHead(200, { "content-type": "text/plain" }); res.end("internal"); return; }
    if (!existsSync(p)) { res.writeHead(404); res.end("not found"); return; }
    const headers = { "content-type": TYPES[path.extname(p.pathname)] ?? "application/octet-stream" };
    if (site === "broken") headers["x-frame-options"] = "SAMEORIGIN";
    const send = () => { res.writeHead(200, headers); res.end(readFileSync(p)); };
    if (site === "slow" && file === "index.html") setTimeout(send, 4000); else send();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  const tmp = http.createServer();
  await new Promise((r) => tmp.listen(0, "127.0.0.1", r));
  closedUrl = `http://127.0.0.1:${tmp.address().port}/`;
  await new Promise((r) => tmp.close(r));
  browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
});
after(async () => { await browser?.close(); server?.close(); });

const results = {};
const measure = async (site) => (results[site] ??= await measureSite(browser, `${base}/${site}/`, { shotsDir, allowPrivate: true, timeoutMs: 15000 }));

test("a good page is ok, usable, embeddable, and its description loses phone and email", async () => {
  const m = await measure("good");
  assert.equal(m.status, "ok");
  assert.ok(m.measured.usability >= 85, `usability ${m.measured.usability}`);
  assert.equal(m.embeddable, true);
  assert.equal(m.title, "Green Leaf Bakery | Fresh bread in Karachi");
  assert.doesNotMatch(m.description, /1234567|hello@/);
  assert.match(m.description, /Fresh sourdough every morning/);
  assert.equal(m.starter, false);
  assert.match(m.fingerprint.minhash, /^[0-9a-f]{512}$/);
  assert.match(m.fingerprint.dhash, /^[0-9a-f]{16}$/);
  assert.match(m.fingerprint.outline, /^header,h1,nav,main,section,h2/);
  assert.ok(m.digest.headings.includes("Our bread"));
  assert.ok(m.digest.text.split(/\s+/).length <= 300);
});

test("screenshots: desktop 800 px wide for judging, plus the phone view", async () => {
  const m = await measure("good");
  const png = readFileSync(m.shots.desktop);
  assert.equal(png.readUInt32BE(16), 800);
  assert.ok(existsSync(m.shots.phone));
});

test("a slow page scores lower on speed", async () => {
  const [good, slow] = [await measure("good"), await measure("slow")];
  assert.ok(slow.measured.raw.desktop.lcpMs > 3500, `lcp ${slow.measured.raw.desktop.lcpMs}`);
  assert.ok(slow.measured.usability < good.measured.usability);
});

test("a broken page loses points for errors and accessibility, and refuses framing", async () => {
  const [good, broken] = [await measure("good"), await measure("broken")];
  assert.ok(broken.measured.raw.desktop.errors >= 1);
  assert.ok(broken.measured.raw.desktop.failedRequests >= 1);
  assert.ok(broken.measured.raw.desktop.axeSerious > good.measured.raw.desktop.axeSerious);
  assert.ok(broken.measured.usability < good.measured.usability);
  assert.equal(broken.embeddable, false);
});

test("a starter template is flagged", async () => {
  assert.equal((await measure("starter")).starter, true);
});

test("a site that is down is offline, quickly, without throwing", async () => {
  const t = Date.now();
  const m = await measureSite(browser, closedUrl, { shotsDir, allowPrivate: true, timeoutMs: 5000 });
  assert.equal(m.status, "offline");
  assert.ok(Date.now() - t < 15000);
});

test("stripContacts drops whole sentences that held a phone number or email", async () => {
  const { stripContacts } = await import("../measure.mjs");
  assert.equal(stripContacts("Fresh sourdough every morning. Call +92 300 1234567 or email hello@greenleaf.example to order."), "Fresh sourdough every morning.");
  assert.equal(stripContacts("Portfolio of Sara. Reach me: sara@example.com"), "Portfolio of Sara.");
  assert.equal(stripContacts("Open daily from 9 to 5"), "Open daily from 9 to 5");
});

test("a site that redirects to a sign-in page is blocked, not ranked", async () => {
  const m = await measureSite(browser, `${base}/redirect/`, { shotsDir, allowPrivate: true, timeoutMs: 10000 });
  assert.equal(m.status, "blocked");
});

test("a page that shows its content but never fires load is still measured", async () => {
  const m = await measureSite(browser, `${base}/hang/`, { shotsDir, allowPrivate: true, timeoutMs: 5000 });
  assert.equal(m.status, "ok");
  assert.match(m.digest.text, /never finishes loading/);
});

test("stripContacts leaves clean text alone and doesn't take years or prices for phone numbers", async () => {
  const { stripContacts } = await import("../measure.mjs");
  assert.equal(stripContacts("Visit vibenplay.fun today. Prices from $4.99 for version 2.0"), "Visit vibenplay.fun today. Prices from $4.99 for version 2.0");
  assert.equal(stripContacts("Serving Karachi 2010 - 2024 with love"), "Serving Karachi 2010 - 2024 with love");
  assert.equal(stripContacts("Open 9:00 - 17:00 daily. Call 0300 1234567 today."), "Open 9:00 - 17:00 daily.");
  assert.equal(stripContacts("WhatsApp us on +923001234567. We deliver."), "We deliver.");
});

test("a student's app whose first screen is its own sign-in page is measured, not blocked", async () => {
  const m = await measureSite(browser, `${base}/ownapp/`, { shotsDir, allowPrivate: true, timeoutMs: 10000 });
  assert.equal(m.status, "ok");
  assert.equal(m.title, "Shop workspace sign in");
});

test("re-measuring some sites adds to the run's results instead of replacing them", async () => {
  const { mergeResults } = await import("../measure.mjs");
  const before = { runAt: "2026-11-28", results: { a: { status: "ok" }, b: { status: "blocked" } } };
  assert.deepEqual(mergeResults(before, { b: { status: "ok" } }, "2026-11-29"),
    { runAt: "2026-11-29", results: { a: { status: "ok" }, b: { status: "ok" } } });
  assert.deepEqual(mergeResults(null, { c: { status: "ok" } }, "2026-11-29"), { runAt: "2026-11-29", results: { c: { status: "ok" } } });
});

test("links to this machine, a private network or cloud metadata are never opened", async () => {
  const m = await measureSite(browser, `${base}/good/`, { shotsDir, timeoutMs: 5000 });
  assert.deepEqual(m, { status: "offline", error: "not a public address" });
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1",
    "::ffff:7f00:1", "::ffff:a9fe:a9fe", "::7f00:1", "64:ff9b::a9fe:a9fe", "64:ff9b::127.0.0.1"]) {
    assert.equal(isPrivateAddress(ip), true, ip);
  }
  for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1111", "::ffff:808:808"]) assert.equal(isPrivateAddress(ip), false, ip);
  // the URL parser writes these in hex ([::ffff:7f00:1]), which once slipped through
  assert.equal(await isPublicUrl("http://[::ffff:127.0.0.1]/"), false);
  assert.equal(await isPublicUrl("http://[::ffff:169.254.169.254]/latest/meta-data/"), false);
  // a host that doesn't exist may be tried (it just fails); any other lookup failure is refused
  assert.equal(await isPublicUrl("https://gone.example/", async () => { throw Object.assign(new Error("x"), { code: "ENOTFOUND" }); }), true);
  assert.equal(await isPublicUrl("https://flaky.example/", async () => { throw Object.assign(new Error("x"), { code: "EAI_AGAIN" }); }), false);
  assert.equal(await isPublicUrl("http://localhost:3000/"), false);
  assert.equal(await isPublicUrl("https://printer.local/"), false);
  assert.equal(await isPublicUrl("https://metadata.google.internal/"), false);
  assert.equal(await isPublicUrl("https://[::1]/"), false);
  assert.equal(await isPublicUrl("ftp://example.com/"), false);
  assert.equal(await isPublicUrl("https://sneaky.example/", async () => [{ address: "10.0.0.5" }]), false);
  assert.equal(await isPublicUrl("https://fine.example/", async () => [{ address: "93.184.215.14" }]), true);
});

test("a page's pictures, frames and redirects to this machine are never fetched", async () => {
  const trusted = [new URL(base).host];
  const m = await measureSite(browser, `${base}/leaky/`, { shotsDir, timeoutMs: 15000, trusted });
  assert.equal(m.status, "ok");
  assert.equal(secretHits, 0);
  const r = await measureSite(browser, `${base}/redirect/`, { shotsDir, timeoutMs: 15000, trusted });
  assert.equal(r.status, "offline");
});

test("a request still being checked when its page closes is refused, without stopping the run", async () => {
  const closed = () => { throw new Error("Target page, context or browser has been closed"); };
  let handler;
  const context = {
    route: async (_, fn) => { handler = fn; },
    request: { fetch: async () => ({ status: () => 200, headers: () => ({}), dispose: async () => closed() }) },
  };
  await guardRequests(context, { trusted: ["site.test"] });
  const calls = [];
  await handler({
    request: () => ({ url: () => "https://site.test/", isNavigationRequest: () => true }),
    continue: async () => { calls.push("continue"); },
    abort: async () => { calls.push("abort"); closed(); },
  });
  assert.deepEqual(calls, ["abort"]);
});
