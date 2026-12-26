/* Visits every link in data/gallery/links.json in a real browser, at desktop (1280×800) and phone
   (390×844) size, and measures what the scoring needs: speed, phone fit, accessibility (axe-core),
   errors, contrast, layout shift, images and fonts. It also takes the screenshots the Claude
   session judges from, and the fingerprints that tell whether a site changed.

   PW_CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/gallery/measure.mjs [--only <url>[,<url>…]]

   Writes data/gallery/.run/measurements.json and data/gallery/.shots/ (both git-ignored). */
import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { designMeasuredScore, usabilityScore } from "./lib/score.mjs";
import { minhash } from "./lib/unique.mjs";

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const VIEWS = {
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 0.625, tap: 24 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, tap: 40 },
};
const STARTER = /welcome to your (new|blank) (app|project|site)|start building your|your blank app|get started by editing|edit src\/app|vite \+ react|this is a blank/i;
// Phone-number candidates; only runs with 10 or more digits count (so years, prices and times don't).
const PHONE = /\+?\d[\d\s().-]{7,}\d/g;
const isPhone = (s) => (s.match(/\d/g) ?? []).length >= 10;
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;

/** Drops every sentence that held a phone number or email address; other text is left as it is. */
export function stripContacts(text) {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  const marked = clean.replace(EMAIL, "\u0000").replace(PHONE, (m) => (isPhone(m) ? "\u0000" : m));
  if (!marked.includes("\u0000")) return clean;
  return marked.split(/(?<=[.!?])\s+/).filter((s) => !s.includes("\u0000")).join(" ").trim();
}

// Collected in the page from the start: largest contentful paint and layout shift.
const INIT = () => {
  window.__lt = { lcp: 0, cls: 0 };
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.lcp = Math.max(window.__lt.lcp, e.startTime); })
      .observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__lt.cls += e.value; })
      .observe({ type: "layout-shift", buffered: true });
  } catch {}
};

// Runs in the page after it has loaded: everything except axe.
const READ = (tap) => {
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
  };
  const targets = [...document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, [role=button]")].filter(visible);
  const small = targets.filter((el) => { const r = el.getBoundingClientRect(); return r.width < tap || r.height < tap; }).length;
  const imgs = [...document.images].filter(visible);
  const badImages = imgs.filter((img) => {
    if (img.complete && img.naturalWidth === 0) return true; // broken
    if (!img.naturalWidth) return false;
    const r = img.getBoundingClientRect();
    const fit = getComputedStyle(img).objectFit;
    const upscaled = r.width > img.naturalWidth * 1.5 && !/\.svg($|\?)/i.test(img.currentSrc);
    const distorted = fit === "fill" && Math.abs(r.width / r.height - img.naturalWidth / img.naturalHeight) > 0.15 * (img.naturalWidth / img.naturalHeight);
    return upscaled || distorted;
  }).length;
  const fonts = new Set();
  for (const el of [...document.querySelectorAll("h1,h2,h3,h4,p,a,li,button,span,label")].slice(0, 400)) {
    if (visible(el) && el.textContent.trim()) fonts.add(getComputedStyle(el).fontFamily.split(",")[0].replace(/["']/g, "").trim().toLowerCase());
  }
  const text = (document.body?.innerText ?? "").replace(/\s+/g, " ").trim();
  const outline = [...document.querySelectorAll("h1,h2,h3,nav,header,main,section,article,aside,form,footer,table")]
    .slice(0, 60).map((el) => el.tagName.toLowerCase()).join(",");
  const meta = (sel) => document.querySelector(sel)?.getAttribute("content") ?? "";
  return {
    lcp: window.__lt?.lcp ?? 0,
    load: performance.getEntriesByType("navigation")[0]?.loadEventEnd ?? 0,
    cls: window.__lt?.cls ?? 0,
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
    smallTapFraction: targets.length ? small / targets.length : 0,
    badImages,
    fontFamilies: fonts.size,
    title: document.title.trim(),
    description: meta('meta[name="description"]') || meta('meta[property="og:description"]'),
    headings: [...document.querySelectorAll("h1,h2,h3")].filter(visible).map((h) => h.textContent.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 12),
    text: text.slice(0, 20000),
    outline,
    pageHeight: document.documentElement.scrollHeight,
  };
};

/** The IPv4 address an IPv6 address carries (::ffff:a.b.c.d, ::a.b.c.d, 64:ff9b::a.b.c.d, also written in hex), or null. */
function embeddedIPv4(x) {
  const m = /^(?:::ffff:|::|64:ff9b::)(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/.exec(x);
  if (!m) return null;
  if (m[1]) return m[1];
  const hi = parseInt(m[2], 16), lo = parseInt(m[3], 16);
  return [hi >> 8, hi & 255, lo >> 8, lo & 255].join(".");
}

/** True for addresses on this machine or a private network (and cloud metadata), which no student site uses. */
export function isPrivateAddress(ip) {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (v === 6) {
    const x = ip.toLowerCase();
    const v4 = embeddedIPv4(x);
    if (v4) return isPrivateAddress(v4);
    return x === "::" || x === "::1" || /^f[cd]/.test(x) || /^fe[89ab]/.test(x);
  }
  return false;
}

/**
 * Whether a link may be visited: a web address whose host is on the public internet. A chat link to
 * localhost, a private network or the cloud metadata address is never opened, so nothing from this
 * machine's network can end up in a screenshot or on the page. A host that doesn't exist is allowed
 * (the visit just fails and the site is marked offline); any other lookup failure is refused.
 */
export async function isPublicUrl(url, resolve = (h) => lookup(h, { all: true })) {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return false;
  if (isIP(host)) return !isPrivateAddress(host);
  try {
    const found = await resolve(host);
    return found.length > 0 && found.every((a) => !isPrivateAddress(a.address));
  } catch (e) {
    return e?.code === "ENOTFOUND";
  }
}

/**
 * Checks every request a page makes (the page itself, frames, pictures, scripts…) before the browser
 * sends it, and refuses any to a non-public address. The browser follows redirects without asking
 * again, so for pages and frames the redirect chain is walked here first, every hop checked, and the
 * browser only goes ahead if all of them are public (the final address is checked again after the
 * visit). Answers are kept per host, so a page with many requests looks each host up once.
 * `trusted` (tests only) lists hosts to let through.
 */
export async function guardRequests(context, { trusted = [], resolve } = {}) {
  const verdicts = new Map();
  const allowed = (url) => {
    let host;
    try { host = new URL(url).host; } catch { return Promise.resolve(false); }
    if (trusted.includes(host)) return Promise.resolve(true);
    if (!verdicts.has(host)) verdicts.set(host, isPublicUrl(url, resolve));
    return verdicts.get(host);
  };
  const chainAllowed = async (url) => {
    for (let hop = 0; hop < 10; hop++) {
      if (!(await allowed(url))) return false;
      let res;
      try {
        res = await context.request.fetch(url, { maxRedirects: 0, failOnStatusCode: false, timeout: 15000 });
      } catch {
        return true; // can't be reached: the browser's own visit fails the same way
      }
      const location = res.status() >= 300 && res.status() < 400 ? res.headers().location : null;
      await res.dispose();
      if (!location) return true;
      url = new URL(location, url).href;
    }
    return false;
  };
  await context.route("**/*", async (route) => {
    const req = route.request();
    try {
      const ok = req.isNavigationRequest() ? await chainAllowed(req.url()) : await allowed(req.url());
      await (ok ? route.continue() : route.abort("blockedbyclient"));
    } catch {
      // The page closed while its request was being checked: refuse it, and let the run carry on.
      await route.abort("blockedbyclient").catch(() => {});
    }
  });
}

// 64-bit difference hash of an image (9×8 grayscale), computed on a blank page's canvas.
const hashPages = new WeakMap();
async function dhashOf(browser, png) {
  // One blank page is reused for every picture, instead of opening a page per site.
  if (!hashPages.has(browser)) hashPages.set(browser, browser.newPage());
  const page = await hashPages.get(browser);
  {
    return await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = 9; c.height = 8;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0, 9, 8);
      const d = g.getImageData(0, 0, 9, 8).data;
      const lum = (x, y) => { const i = (y * 9 + x) * 4; return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; };
      let bits = "";
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += lum(x, y) > lum(x + 1, y) ? "1" : "0";
      return BigInt(`0b${bits}`).toString(16).padStart(16, "0");
    }, png.toString("base64"));
  }
}

const AUTH_HOSTS = ["vercel.com", "lovable.dev", "accounts.google.com", "app.base44.com", "github.com", "netlify.com", "app.netlify.com", "bolt.new"];

/**
 * True when a visit to `requested` ended on another host's sign-in page: a platform login wall
 * (Lovable preview, Netlify or Vercel protection, Google). A sign-in page on the student's own site
 * is their app's first screen and is measured like any other page.
 */
export function landedOnSignIn(requested, final) {
  const a = new URL(requested), b = new URL(final);
  const host = (u) => u.hostname.replace(/^www\./, "");
  if (host(a) === host(b)) return false;
  return AUTH_HOSTS.includes(host(b)) || /^(accounts|auth|login|sso|signin)\./.test(b.hostname) ||
    /(^|\/)(log-?in|sign-?in|sign-?up|sso|auth|oauth|session|edge-access)(\/|$|\?)/i.test(b.pathname);
}

function frameable(headers) {
  const xfo = (headers["x-frame-options"] ?? "").toLowerCase();
  if (xfo.includes("deny") || xfo.includes("sameorigin")) return false;
  const fa = (headers["content-security-policy"] ?? "").match(/frame-ancestors([^;]*)/i);
  if (fa && !/(^|\s)\*(\s|$)/.test(fa[1])) return false;
  return true;
}

async function measureView(browser, url, name, { shotsDir, timeoutMs, slugName, allowPrivate, trusted }) {
  const { tap, ...options } = VIEWS[name];
  // Certificate errors are not ignored: a site visitors get a warning for is counted as offline.
  const context = await browser.newContext(options);
  if (!allowPrivate) await guardRequests(context, { trusted });
  const page = await context.newPage();
  await page.addInitScript(INIT);
  let errors = 0, failedRequests = 0;
  page.on("pageerror", () => errors++);
  const counted = new Set(["document", "script", "stylesheet", "fetch", "xhr"]);
  page.on("requestfailed", (r) => { if (counted.has(r.resourceType())) failedRequests++; });
  // The page's own address (and its redirects) is judged by its status, not counted as a failed request.
  const isMain = (req) => req.isNavigationRequest() && req.frame() === page.mainFrame();
  page.on("response", (r) => { if (r.status() >= 400 && counted.has(r.request().resourceType()) && !isMain(r.request())) failedRequests++; });
  try {
    // Wait for the page's content, then for "load" if it comes: a page that never finishes loading
    // (one stuck image) is still measured, and its speed scores low on its own.
    const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
    if (!allowPrivate && !trusted.includes(new URL(page.url()).host) && !(await isPublicUrl(page.url()))) throw new Error("redirected to a private address");
    await page.waitForLoadState("load", { timeout: timeoutMs }).catch(() => {});
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(800);
    const r = await page.evaluate(READ, tap);
    await page.addScriptTag({ content: AXE }).catch(() => {});
    const axe = await page
      .evaluate(async () => {
        if (!window.axe) return null;
        const res = await window.axe.run(document, { resultTypes: ["violations"] });
        const serious = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
        return {
          serious: serious.filter((v) => v.id !== "color-contrast").reduce((n, v) => n + v.nodes.length, 0),
          contrast: (res.violations.find((v) => v.id === "color-contrast")?.nodes.length) ?? 0,
        };
      })
      .catch(() => null);
    let shot = null;
    if (name === "desktop") {
      shot = path.join(shotsDir, `${slugName}-desktop.png`);
      await page.screenshot({ path: shot, fullPage: true, clip: { x: 0, y: 0, width: 1280, height: Math.min(1600, Math.max(800, r.pageHeight)) } });
    } else {
      shot = path.join(shotsDir, `${slugName}-phone.png`);
      await page.screenshot({ path: shot });
    }
    return {
      status: (response && response.status() >= 400) || landedOnSignIn(url, page.url()) ? "blocked" : "ok",
      headers: response ? await response.allHeaders() : {},
      read: r,
      shot,
      raw: {
        lcpMs: Math.round(r.lcp || r.load),
        overflow: r.overflow,
        smallTapFraction: Math.round(r.smallTapFraction * 1000) / 1000,
        axeSerious: axe?.serious ?? 0,
        errors,
        failedRequests,
        contrastFailures: axe?.contrast ?? 0,
        cls: Math.round(r.cls * 1000) / 1000,
        badImages: r.badImages,
        fontFamilies: r.fontFamilies,
      },
    };
  } catch (e) {
    return { status: "offline", error: String(e.message ?? e).split("\n")[0] };
  } finally {
    await context.close();
  }
}

/**
 * Measures one site. Never throws: a site that can't be opened comes back `offline`.
 * `allowPrivate` and `trusted` (hosts let through) are for the tests only, whose pages are served from this machine.
 */
export async function measureSite(browser, url, { shotsDir, timeoutMs = 30000, allowPrivate = false, trusted = [] } = {}) {
  mkdirSync(shotsDir, { recursive: true });
  const slugName = createHash("sha1").update(url).digest("hex").slice(0, 12);
  const opts = { shotsDir, timeoutMs, slugName, allowPrivate, trusted };
  if (!allowPrivate && !trusted.includes(new URL(url).host) && !(await isPublicUrl(url))) return { status: "offline", error: "not a public address" };
  const guard = (p) => {
    let timer;
    const late = new Promise((r) => { timer = setTimeout(() => r({ status: "offline", error: "timed out" }), timeoutMs * 2 + 20000); });
    return Promise.race([p, late]).finally(() => clearTimeout(timer));
  };
  const desktop = await guard(measureView(browser, url, "desktop", opts));
  if (desktop.status === "offline") return { status: "offline", error: desktop.error };
  const phone = await guard(measureView(browser, url, "phone", opts));
  if (phone.status === "offline") return { status: "offline", error: phone.error };
  const r = desktop.read;
  const base = { title: r.title, description: stripContacts(r.description), embeddable: frameable(desktop.headers) };
  // A sign-in wall on either size (some platforms only show it on phones) means the site can't be judged.
  if (desktop.status === "blocked" || phone.status === "blocked") return { status: "blocked", ...base };
  const raw = { desktop: desktop.raw, phone: phone.raw };
  const words = stripContacts(r.text).split(" ");
  return {
    status: "ok",
    ...base,
    fingerprint: { minhash: minhash(r.text), dhash: await dhashOf(browser, readFileSync(desktop.shot)), outline: r.outline },
    starter: STARTER.test(r.text),
    measured: { usability: usabilityScore(raw), designMeasured: designMeasuredScore(raw), raw },
    digest: { headings: r.headings.map(stripContacts), text: words.slice(0, 300).join(" ") },
    shots: { desktop: desktop.shot, phone: phone.shot },
  };
}

/** Adds a run's results to an earlier run's (re-measuring a few sites keeps the rest). */
export function mergeResults(previous, results, runAt) {
  return { runAt, results: { ...(previous?.results ?? {}), ...results } };
}

/** Runs `fn` over `items`, `n` at a time. */
async function pool(items, n, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) await fn(items[next++]);
  }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const data = path.join(root, "data/gallery");
  const args = process.argv.slice(2);
  const at = args.indexOf("--only");
  const only = at >= 0 ? args[at + 1] : null;
  if ((at >= 0 && (!only || only.startsWith("--"))) || args.some((a, i) => a !== "--only" && !(at >= 0 && i === at + 1))) {
    console.error("Usage: node tools/gallery/measure.mjs [--only <url>[,<url>…]]");
    process.exit(1);
  }
  const { links } = JSON.parse(readFileSync(path.join(data, "links.json"), "utf8"));
  const onlyList = only ? only.split(",") : null;
  const urls = links.map((l) => l.url).filter((u) => !onlyList || onlyList.includes(u));
  const shotsDir = path.join(data, ".shots");
  mkdirSync(path.join(data, ".run"), { recursive: true });
  // The published page as it was before this regeneration, for the pull request summary.
  if (!only) writeFileSync(path.join(data, ".run/baseline.html"), readFileSync(path.join(root, "student-websites.html")));
  const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
  const results = {};
  let done = 0;
  await pool(urls, 4, async (url) => {
    results[url] = await measureSite(browser, url, { shotsDir });
    done++;
    console.log(`[${done}/${urls.length}] ${results[url].status.padEnd(7)} ${url}${results[url].error ? `  (${results[url].error})` : ""}`);
  });
  await browser.close();
  const file = path.join(data, ".run/measurements.json");
  const previous = only && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
  const out = mergeResults(previous, results, new Date().toISOString().slice(0, 10));
  writeFileSync(file, JSON.stringify(out, null, 2) + "\n");
  const counts = Object.values(results).reduce((m, r) => ((m[r.status] = (m[r.status] ?? 0) + 1), m), {});
  console.log(`Measured ${urls.length}: ${JSON.stringify(counts)}. Wrote data/gallery/.run/measurements.json.`);
  if ((counts.offline ?? 0) > urls.length / 2) {
    console.log("More than half the sites look offline. If the errors mention a proxy or blocked host, this environment can't reach the internet: see the skill's preconditions.");
  }
}
