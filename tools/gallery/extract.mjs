/* Reads a WhatsApp chat export on the owner's PC and updates data/gallery/links.json with the
   website links students posted. Only links and the dates they were posted are kept: no names,
   phone numbers or message text. The export itself is never copied into the repository.

   node tools/gallery/extract.mjs "<path to the export .zip or .txt>" [--export-date YYYY-MM-DD]

   Reads Android ("24/11/2026, 21:05 - Name: text") and iPhone ("[24/11/2026, 21:05:33] Name: text")
   exports, day-first or month-first (detected from the file). No dependencies. */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normaliseUrl } from "./lib/model.mjs";

// A message starts with a date: "[d/m/y, time] " (iPhone) or "d/m/y, time - " (Android).
const LINE = /^‎?\[?(\d{1,2})[/.](\d{1,2})[/.](\d{2,4}),? [^\]\-]*?(?:\] | - )/;
const URL_RE = /\bhttps?:\/\/[^\s<>"'`]+/gi;
// Links pasted without "https://", on the hosts students use.
const BARE_RE = /(?<![\w./-])(?:[a-z0-9-]+\.)+(?:lovable\.app|vercel\.app|netlify\.app|github\.io|base44\.app|bolt\.host|freebuff\.app)(?:\/[^\s<>"'`]*)?/gi;

/** The files inside a zip archive, by name (stored or deflated entries; enough for WhatsApp exports). */
function unzip(buf) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error("This .zip file couldn't be read.");
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  const files = new Map();
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    files.set(name, () => {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + size);
      return method === 0 ? data : inflateRawSync(data);
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

/** The chat text of a WhatsApp export: a .txt file, or the .zip WhatsApp makes (iPhone "_chat.txt", Android "WhatsApp Chat with …txt"). */
export function readChatExport(file) {
  const buf = readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x04034b50) return buf.toString("utf8");
  const files = unzip(buf);
  const name = [...files.keys()].find((n) => /(^|\/)(_chat\.txt|WhatsApp Chat[^/]*\.txt)$/i.test(n)) ?? [...files.keys()].find((n) => /\.txt$/i.test(n));
  if (!name) throw new Error("There's no WhatsApp chat (.txt) inside this .zip file.");
  return files.get(name)().toString("utf8");
}

/** Links that are never student websites: chat and video, documents, social networks, AI tools,
    news, code hosting (github.io pages are kept) and this site itself. Anything else that isn't a
    student's site goes in data/gallery/removed.json with the reason "not-a-site". */
const IGNORE = [
  "chat.whatsapp.com", "wa.me", "whatsapp.com", "youtube.com", "youtu.be", "zoom.us", "meet.google.com",
  "docs.google.com", "drive.google.com", "forms.gle", "colab.research.google.com", "notion.so", "canva.com",
  "linkedin.com", "facebook.com", "fb.com", "instagram.com", "x.com", "twitter.com", "tiktok.com", "threads.net", "reddit.com", "medium.com",
  "chatgpt.com", "openai.com", "claude.ai", "claude.com", "anthropic.com", "gemini.google.com", "openrouter.ai", "ollama.com",
  "huggingface.co", "perplexity.ai", "deepseek.com", "modelcontextprotocol.io", "cursor.com", "lovable.dev",
  "github.com", "gitlab.com", "npmjs.com", "stackoverflow.com", "techcrunch.com", "theverge.com", "wikipedia.org",
  "piaic.org", "panaversity.org", "learning-today.com",
];
const ignored = (url) => {
  const host = new URL(url).hostname.replace(/^www\./, "");
  return IGNORE.some((d) => host === d || host.endsWith(`.${d}`));
};

function dayFirst(lines) {
  for (const l of lines) {
    const m = l.replace(INVISIBLE, "").match(LINE);
    if (!m) continue;
    if (Number(m[1]) > 12) return true;
    if (Number(m[2]) > 12) return false;
  }
  return true;
}

const trimUrl = (u) => u.replace(/[.,;:!?)\]}*_]+$/, "");
// Direction marks and other invisible characters WhatsApp puts around names, links and Urdu text.
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g;

function isoDate(m, df) {
  const [a, b, y] = [Number(m[1]), Number(m[2]), m[3]];
  const [d, mo] = df ? [a, b] : [b, a];
  const year = y.length === 2 ? `20${y}` : y;
  return `${year}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** The date of the chat's last message (the export date when none is given). */
export function lastMessageDate(text) {
  const lines = text.split(/\r?\n/);
  const df = dayFirst(lines);
  let date = null;
  for (const line of lines) {
    const m = line.replace(INVISIBLE, "").match(LINE);
    if (m) date = isoDate(m, df);
  }
  return date;
}

/** Every website link in the chat, in order, with the date its message was sent. */
export function parseChat(text) {
  const lines = text.split(/\r?\n/);
  const df = dayFirst(lines);
  const out = [];
  let date = null;
  for (const rawLine of lines) {
    const line = rawLine.replace(INVISIBLE, "");
    const m = line.match(LINE);
    let body = line;
    if (m) {
      date = isoDate(m, df);
      body = line.slice(m[0].length);
    }
    if (!date) continue;
    const found = [...(body.match(URL_RE) ?? [])];
    const withoutFull = body.replace(URL_RE, " ");
    for (const bare of withoutFull.match(BARE_RE) ?? []) found.push(`https://${bare}`);
    for (const raw of found) {
      let url;
      try {
        url = normaliseUrl(trimUrl(raw));
      } catch {
        continue;
      }
      if (!ignored(url)) out.push({ url, date });
    }
  }
  return out;
}

/**
 * Merges the links found in an export into links.json's list. Exports hold the whole chat, so a
 * link's count is the larger of the saved and the new one; its first date is the earliest seen.
 */
export function mergeLinks(existing, found, removed) {
  // removed.json is edited by hand, so its links are put in the same spelling as the chat's.
  const same = (u) => { try { return normaliseUrl(u); } catch { return u; } };
  const removedSet = new Set(removed.map((r) => same(r.url)));
  // A short link (bit.ly…) with movedTo counts as a post of the address it opens.
  const movedTo = new Map(removed.filter((r) => r.movedTo).map((r) => [same(r.url), normaliseUrl(r.movedTo)]));
  const byUrl = new Map(existing.links.map((l) => [l.url, { ...l }]));
  const counts = new Map();
  const added = [];
  let skipped = 0;
  const skippedUrls = new Set();
  for (const f of found) {
    const { date } = f;
    const url = movedTo.get(f.url) ?? f.url;
    if (removedSet.has(url)) {
      if (!skippedUrls.has(url)) skipped++;
      skippedUrls.add(url);
      continue;
    }
    counts.set(url, (counts.get(url) ?? 0) + 1);
    const l = byUrl.get(url);
    if (!l) {
      byUrl.set(url, { url, firstPosted: date, lastPosted: date, times: 1 });
      added.push(url);
    } else {
      if (date < l.firstPosted) l.firstPosted = date;
      if (date > l.lastPosted) l.lastPosted = date;
    }
  }
  for (const [url, n] of counts) byUrl.get(url).times = Math.max(byUrl.get(url).times ?? 1, n);
  for (const url of removedSet) byUrl.delete(url);
  // Saved links keep their order (it is the order cards appear in); new ones go at the end, oldest first.
  const addedSet = new Set(added);
  const kept = [...byUrl.values()].filter((l) => !addedSet.has(l.url));
  const fresh = [...byUrl.values()].filter((l) => addedSet.has(l.url))
    .sort((a, b) => a.firstPosted.localeCompare(b.firstPosted) || a.url.localeCompare(b.url));
  const links = [...kept, ...fresh];
  return { links, added, skipped };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--export-date");
  const exportDateArg = at >= 0 ? args[at + 1] : null;
  const file = args.find((a, i) => !a.startsWith("--") && !(at >= 0 && i === at + 1));
  const unknown = args.filter((a) => a.startsWith("--") && a !== "--export-date");
  if (at >= 0 && !/^\d{4}-\d{2}-\d{2}$/.test(exportDateArg ?? "")) {
    console.error("--export-date needs a date written YYYY-MM-DD, e.g. --export-date 2026-12-09");
    process.exit(1);
  }
  if (unknown.length) {
    console.error(`Unknown option ${unknown.join(", ")}. The only option is --export-date YYYY-MM-DD.`);
    process.exit(1);
  }
  if (!file) {
    console.error('Usage: node tools/gallery/extract.mjs "<path to the WhatsApp export .zip or .txt>" [--export-date YYYY-MM-DD]');
    process.exit(1);
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const linksFile = path.join(root, "data/gallery/links.json");
  const removedFile = path.join(root, "data/gallery/removed.json");
  const existing = existsSync(linksFile) ? JSON.parse(readFileSync(linksFile, "utf8")) : { exportDate: null, links: [] };
  const removed = existsSync(removedFile) ? JSON.parse(readFileSync(removedFile, "utf8")) : [];
  const text = readChatExport(file);
  const found = parseChat(text);
  if (found.length === 0) {
    console.error("No links found. Is this a WhatsApp chat export (.zip or .txt)?");
    process.exit(1);
  }
  const { links, added, skipped } = mergeLinks(existing, found, removed);
  const exportDate = exportDateArg ?? lastMessageDate(text);
  writeFileSync(linksFile, JSON.stringify({ exportDate, links }, null, 2) + "\n");
  console.log(`found ${new Set(found.map((f) => f.url)).size}, new ${added.length}, skipped (removed) ${skipped}; export date ${exportDate}`);
  for (const url of added) console.log(`  new: ${url}`);
  console.log("Check the new links are students' websites. For any that isn't, add it to data/gallery/removed.json as");
  console.log('  { "url": "<link>", "reason": "not-a-site" }  and run this again. Then commit data/gallery/links.json.');
}
