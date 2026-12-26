import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePage } from "../lib/parse-page.mjs";
import { searchText } from "../lib/model.mjs";
import { readRepo } from "./helpers.mjs";

const page = readRepo("student-websites.html");
// The page is regenerated from links.json, so its expected numbers come from there too.
const saved = JSON.parse(readRepo("data/gallery/links.json"));
// The page dates a site by when it was first posted, so a later repost does not count.
const lastPosted = saved.links.map((l) => l.firstPosted).sort().at(-1);

test("parsePage reads the committed page", () => {
  const m = parsePage(page);
  assert.equal(m.cards.length, saved.links.length);
  assert.equal(m.cards.filter((c) => c.scores).length, (page.match(/data-overall="/g) ?? []).length);
  assert.equal(m.exportDate, saved.exportDate);
  assert.equal(m.firstPosted, "2026-10-20");
  assert.equal(m.lastPosted, lastPosted);
  const first = m.cards[0];
  const attrs = page.match(/<li class="site"[^>]*>/)[0];
  const num = (k) => Number(attrs.match(new RegExp(`data-${k}="(\\d+)"`))[1]);
  assert.deepEqual(first.scores, Object.fromEntries(["overall", "concept", "uniqueness", "design", "usability"].map((k) => [k, num(k)])));
  assert.equal(first.kind, "Portfolio");
  assert.equal(first.color, "#0b6159");
  assert.equal(first.posted, "20 Oct");
  assert.equal(first.platform, "Lovable");
  assert.equal(first.url, "https://agentic-ai-answer-studio.lovable.app");
  assert.equal(m.cards.filter((c) => !c.embeddable).length, m.cards.length - (page.match(/data-src="/g) ?? []).length);
  assert.ok(m.cards.some((c) => c.offline && !c.scores));
  assert.equal(first.timesPosted, 1);
  assert.equal(m.cards.filter((c) => c.timesPosted > 1).length, saved.links.filter((l) => l.times > 1).length);
});

test("searchText reproduces every card's data-q", () => {
  const decode = (x) => x.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const qs = [...page.matchAll(/<li class="site"[^>]*data-q="([^"]*)"/g)].map((x) => decode(x[1]));
  const m = parsePage(page);
  assert.equal(qs.length, m.cards.length);
  m.cards.forEach((c, i) => assert.equal(searchText(c), qs[i], c.url));
});
