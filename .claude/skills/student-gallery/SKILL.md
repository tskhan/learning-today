---
name: student-gallery
description: Regenerate student-websites.html from a WhatsApp chat export the owner attaches (or a pushed data/gallery/links.json): extract the links, measure every site, judge the new or changed ones, build, check, and merge. Use when the owner shares a WhatsApp export or says "regenerate the gallery".
---

# Regenerate the student websites gallery

The generator lives in `tools/gallery/`; the rules the page must meet are in `docs/student-gallery.md`; the design is `docs/superpowers/specs/2026-11-28-student-gallery-generator-design.md`. **You** do the judging, by looking at screenshots: no script calls an AI service and no API key is used.

## 0. Before you start

**If the owner attached a WhatsApp export** (`.zip` or `.txt`), that is the whole request: run every step below without asking anything. Start on a branch made fresh from `origin/main`.

1. Leave the file where the upload put it; never copy or move it into the repository. Run
   `node tools/gallery/extract.mjs "<path to the attached file>"` from the repo root. It reads the chat (zip or text), keeps only links and the dates they were posted, and updates `data/gallery/links.json`.
2. Delete the uploaded file once extract has run (if the upload sits inside the repo folder, delete it before anything is committed). `git status` must show no chat file; `.gitignore` and `tools/gallery/test/privacy.test.mjs` back this up.
3. Check every link extract prints as **new**: open it (or its title in measure's output later) and decide whether it's a student's website. Anything that isn't (a tool, an article, a profile, a video) goes in `data/gallery/removed.json` as `{ "url": "…", "reason": "not-a-site" }`; then run extract again so links.json drops it.

Never ask for the chat export, never paste its contents anywhere, and never commit it. Without an attachment, `data/gallery/links.json` must already be up to date (the owner can still run extract on their PC and push it).
- If a link in `links.json` isn't a student's website, add it to `removed.json` as above and remove it from `links.json`; the build then drops it everywhere.
- This needs to reach students' sites (lovable.app, vercel.app, netlify.app, …). In a cloud session, check with `get_environment`; if those hosts are blocked, propose a personal environment with open internet access for this repository (the owner approves) and stop until it's in place. On the owner's PC it works as it is.

## 1. Measure

```bash
cd tools/gallery && npm ci
PW_CHROMIUM_PATH=/opt/pw-browsers/chromium node measure.mjs   # on a PC: npx playwright install chromium, then node measure.mjs
```

It writes `data/gallery/.run/measurements.json` and screenshots in `data/gallery/.shots/` (both git-ignored) and prints each site's status. If more than half come back `offline` with proxy errors, the environment can't reach the internet: go back to step 0.

## 2. Judge, in batches

```bash
node queue.mjs --batch 15
```

It lists the anchors (sites with agreed scores) and then up to 15 sites, each with a desktop and a phone screenshot path and a short text digest.

1. **Calibrate:** open every anchor's screenshots with the Read tool and keep their agreed scores in mind.
2. **Judge each listed site:** open both screenshots with the Read tool, read the digest, then score it with the rubric below.
3. Write the batch as a JSON list to a scratch file and record it:

```json
[{ "url": "https://example.lovable.app", "concept": 78, "designLook": 72, "kind": "Portfolio", "reason": "A clear portfolio with three real projects and a contact form." }]
```

```bash
node record.mjs /path/to/batch.json
```

A batch with any problem is refused whole; fix it and record again. Repeat `queue.mjs` → judge → `record.mjs` until the queue says nothing is left. After every 3 batches run `node build.mjs` and commit `data/gallery/scores.json`, so the progress survives if the session ends (judgments in `.run/` are not committed).

### The rubric (rubric version 1)

Judge what the site shows, not who made it. Scores are whole numbers 0–100.

**Concept:** is the purpose clear and specific, is there real content or a working feature (not placeholders), and does the idea go beyond a template?
- 90+: a specific, original idea, fully built
- 75–89: a clear purpose, complete, fairly standard
- 60–74: understandable but thin or partly placeholder
- 40–59: mostly a generic template
- below 40: unclear or mostly placeholder

**Design-look:** visual hierarchy, spacing, typography, imagery fit, consistency, polish on the phone.
- 90+: looks professionally designed
- 75–89: clean and consistent
- 60–74: fine, with visible rough edges
- below 60: cluttered, broken or unstyled

**Kind:** one of App or game, Business, Food & drink, Learning, Other, Portfolio, Real estate, Shop.

**Reason:** one sentence, at most 160 characters, specific and kind, about the site and never the person. `scores.json` is public: write it as if the student will read it.

Stay consistent with the anchors: a site clearly better than the 80 anchor scores above 80, and so on.

## 3. Build and check

```bash
node build.mjs
node ../check-student-gallery.mjs     # must print OK
npm test                              # PW_CHROMIUM_PATH=/opt/pw-browsers/chromium in a cloud session
```

`build.mjs` writes nothing unless the checker passes. It updates `student-websites.html`, `data/gallery/scores.json` and the Student websites counts (and the export date) in `index.html` and `README.md`, and prints a summary.

## 4. Pull request and merge

Commit `student-websites.html`, `data/gallery/`, `index.html` and `README.md` (never `.run/`, `.shots/` or a chat file) and open a PR into `main`. In its description, from build.mjs's summary:
- the new sites, and links marked not-a-site;
- sites whose overall moved by 5 or more (old → new);
- sites offline or unrated this run.

**The owner has authorised merging this PR without asking** (28 Nov 2026), as long as `node tools/check-student-gallery.mjs` prints OK, `cd tools/gallery && npm test` passes and `cd portal && npx vitest run tests/unit` passes. Merge it, then tell the owner in a few lines: how many sites, the new ones, the biggest moves, anything unrated. If any check fails, don't merge: fix the generator if you can (with a test), otherwise stop at the PR and say what failed. The authorisation covers only this gallery PR (page, data/gallery, the two counts), nothing else.
