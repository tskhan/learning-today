# learning-today.com

A website for learning Claude, built around the **PIAIC Batch 91** class, in two parts:

- **learning-today.com**, a static site: a landing page with the course roadmap and class timeline, every link the class admins shared, a gallery of the websites students built, and a beginner's guide to making animated videos with Claude.
- **portal.learning-today.com**, the members-only **Batch 91 Portal**: students sign up with the batch join code, catch up on every class step by step, track their reading and homework, hand in work, and discuss in one space (formatted messages, pictures, quoted replies, reactions, @mentions, search and marked answers). Members get notifications and emails for new class guides and for replies, quotes and mentions, and students who haven't signed in for a few days get a twice-weekly reminder of what's left. Admins publish class guides and manage members. The source is in [`portal/`](portal/), with its own [README](portal/README.md) and [setup guide](portal/SETUP.md).

**Live:** https://learning-today.com · https://portal.learning-today.com

| | Static site | Batch 91 Portal |
|---|---|---|
| Address | https://learning-today.com | https://portal.learning-today.com |
| Built with | Plain HTML, CSS and JavaScript (no build step, no libraries); the browser's own Web Animations API for animations | Next.js 16.5, React 19.3, TypeScript, Supabase (Auth, Postgres, Storage for pictures), Tiptap 3.35 editor saving Markdown, `marked` 18 + `sanitize-html` |
| Hosted on | GitHub Pages, from `main` | Vercel (Root Directory `portal`), from `main`; Resend sends its emails |
| Tested with | `tools/check-student-gallery.mjs`, the gallery generator's tests (`tools/gallery`, node:test) and link checks in the portal's unit tests | Vitest 5 (unit and database), Playwright 1.65 (browser), Supabase CLI 3.5 (local database) |

> This is an independent learner site. PIAIC, Panaversity and Anthropic run the official programme, book and exams. This site only points to them and records what one class has covered. Check [piaic.org](https://www.piaic.org) for syllabus, fees and dates.

## What's been built

### The static site (frontend, GitHub Pages)

- **Six pages** sharing one theme (`theme.css`) and one script (`site.js`): light and dark mode, condensed Oswald headings, one orange accent, links in running text underlined (not shown by colour alone), a share picture for WhatsApp and social previews, a page of its own for addresses that don't exist, and a header that shows its links inline when they fit and folds them into a menu when they do not.
- **Header:** **Sign-in** is the first menu item, outlined in orange so it stands out, followed by the Class resources dropdown, Core documents, Learn Claude, Make Videos with Claude, PIAIC Batch 91 and Enrol with PIAIC. On wide screens the bar is centred over the page content: the logo starts where the content starts and the menu ends in line with the content's buttons.
- **Home page:** a hero with a typing demo, a pinned link to the next class test, a **Batch 91 Portal** card right after the hero, the Batch 91 class timeline, five core documents with previews, a Learn Claude path, the five-quarter roadmap and Class resources.
- **Exam preparation**, **Links shared in Class**, **Student websites** (210 sites with live previews, search, kind-of-site filters, automated ratings and five rankings) and **Make Videos with Claude**, plus a privacy page that explains both the site and the portal.
- **Student gallery generator** (`tools/gallery/`): after each WhatsApp export, the owner attaches the export in a Claude Code session; the session keeps only the links and dates (the file is deleted, never committed), measures every site, judges the new or changed ones from screenshots (no API key), builds the page and merges it once the checks pass. Unchanged sites keep their scores between exports. [`docs/student-gallery.md`](docs/student-gallery.md) sets the rules (every count, rank and filter is computed from the final list of cards; ranks count only rated sites) and `node tools/check-student-gallery.mjs` checks them.
- Scroll reveals and count-ups (Web Animations API) that respect reduced motion, WebP images in several sizes with fallbacks, a sitemap, and `robots.txt` that keeps the portal source, `docs/` and the student gallery out of search.

### The Batch 91 Portal: frontend (Next.js on Vercel)

- **Sign-in pages:** log in, join the batch (with the join code, then confirming the email address with a code or link), forgot password and reset password. Sign-in forms expire after 10 minutes, and members are signed out after 30 minutes idle, with a warning first. Joining and new passwords are typed twice, with a live strength bar (Weak, Average or Strong) as advice; any password of 8 characters or more is accepted. On wide screens each has a large learning-today logo with a short intro on the left and the form on the right; phones stack them.
- **New class guides:** an email to members the first time a class guide is published (they can turn it off in Profile), and a **New** badge and dashboard banner for a week.
- **Dashboard:** "Welcome, Name" on a member's first day and "Welcome back, Name" after that, a one-line summary, overdue and due-next homework, optional catch-up homework for late joiners, the class list, and the latest discussions in a side column.
- **Classes:** every published class with Reviewed or Not reviewed and homework progress. A **Your progress** card beside the list shows reading and homework bars and what to do next.
- **Class guide:** what was discussed, the material, homework with deadlines and hand-in links, an "I've reviewed this class" checklist and classmates' work. The class's own question thread sits beside the guide on wide screens.
- **Discussions:** threads with reply counts, pinning, class badges and a side card of every class's question thread. Authors can edit or delete their own posts and admins can remove any. Search, topics, and All / Unanswered / Solved / Mine filters (50 at a time, with Show more); unread markers; marking a reply as the answer; emoji reactions; @mentions; drafts saved in the browser for each member; and notifications (with emails) for replies, quotes and mentions.
- **Progress reminders:** twice a week, students who haven't signed in for more than two days get an email with the classes they've reviewed and haven't, and homework not yet done; every email has an unsubscribe link.
- **Writing:** a formatting-as-you-type editor (bold, italic, underline, strikethrough, lists, quote, code, links), saved as Markdown and sanitised on the server. Up to 4 pictures per message, pasted, dropped or picked, shrunk in the browser and shown under the message. **Reply** on any reply quotes it at the top of the new one, like WhatsApp. Hovering a picture shows a magnifier; clicking opens it large in the page (← → between pictures, Esc or a click outside to close). Deleting asks in the portal's own dialog, never the browser's pop-up.
- **Admin:** publish and edit class guides (the same editor and pictures for the summary and each homework), see who handed in what, manage members (make admin, remove and restore, send a one-time reset link, delete for good) and change the join code.
- Forms keep what you typed when something is refused, and one-click buttons (Publish, Pin, Delete, Remove) show a message if they can't do their job instead of failing silently. Saving a class is all-or-nothing. All dates are in Pakistan time. Pages use the full width with side columns on desktop and a single column on phones.

### The Batch 91 Portal: backend (Supabase)

- **Logins** through Supabase Auth. Open sign-up is off; people join only through the portal's form, which checks the join code on the server and then asks them to confirm their email address. After 10 wrong join codes from one network in 15 minutes, sign-up pauses there (and the same limit applies to wrong confirmation codes, requests for a new code and password-reset requests); after 10 wrong passwords for one account (or 50 for any) from one network in 15 minutes, logging in pauses there. As a backstop, every new account starts as removed, and only confirming the email activates it. Every email goes out through Resend from `no-reply@learning-today.com`: confirmation codes, password resets, new class guides, replies, quotes and mentions, and the progress reminders (sent by a Vercel cron job on Mondays and Thursdays).
- **Postgres database** with fifteen tables: profiles, classes, class materials, homework, class reviews, homework status, threads, posts, thread reads (unread markers), notifications, reactions, settings (the join code), signup attempts (wrong join codes, and contact-form messages counted by network address, kept 24 hours), login failures (wrong passwords, kept 24 hours) and email problems (addresses that bounce or report spam, which stop getting portal emails). Saving a class goes through one `save_class_with_images()` function in a single transaction. Pictures live in a private Supabase Storage bucket (`post-images`): members only, signed links, uploaded only through the portal's server into each member's own folder, and files are deleted with their message or class. Each class is emailed to members once (`notified_at`; the admin can retry from Admin → Classes if sending failed), and members can opt out (`profiles.email_new_classes`); reply and reminder emails have their own switches. The eighteen migration files are listed, with when to run each, in [`portal/README.md`](portal/README.md#the-database-supabasemigrations).
- **Every rule is enforced in the database** as well as in the app:
  - Row-level security on every table, so only active members can read anything, students change only their own data and only admins publish.
  - Column-level grants that limit what can be written, and keep hand-in notes private to their author (classmates see only the link).
  - Triggers for the posting rate limit (10 posts in 10 minutes), required hand-in links, a question thread opened automatically for each published class (hidden while the class is a draft, renamed if the class is renumbered, and closed when the class is deleted), thread activity, edit marks, clearing ticks when a hand-in becomes required, and stamping when a class is first published (for the New badge).
  - Picture lists checked by the database (at most 4, members' own uploads only), and storage rules on the picture bucket.
- **Server-only secret key:** the secret key never reaches the browser. Every response carries security headers (HTTPS only, no framing by other sites, and a Content-Security-Policy with a fresh nonce per visit, so injected markup can't run code). Redirects after login are checked against open-redirect tricks. A pasted Supabase URL with extra path is tolerated, and sign-up errors show a short reference code so problems can be traced in the Vercel logs.
- **Tests:** unit tests for the logic (Vitest 5), database tests for every rule and trigger against a local Supabase (Supabase CLI 3.5), and Playwright browser tests of every flow on desktop and phone. All three suites pass before a portal change is merged; GitHub Actions runs the type check, unit tests and a build on every pull request.

## The pages

| Page | What it is |
|---|---|
| [`index.html`](index.html) | Landing page. A path for learning Claude, the PIAIC Batch 91 course details and five-quarter roadmap, five core documents with previews, and links to the pages below. |
| [`exam-prep.html`](exam-prep.html) | **Exam preparation.** What the class's PCAO-F certification exam (3 January 2027) covers, the book chapters to read, a one-week study plan, quick revision, how to answer case-based questions, and where to practise. |
| [`admin-links.html`](admin-links.html) | **Links shared in Class.** The links the class admins posted in the Batch 91 group (from 23 Nov 2026 on, those useful for the course), each admin shown with a photo, with the story behind it from the chat and a description of the link itself. Repeated links are merged, important ones are starred, and the core course documents are labelled. It has download buttons for the Google Slides and Google Doc files, and a download for the practice CSV. |
| [`student-websites.html`](student-websites.html) | A gallery of the 210 websites students posted (131 on Lovable, 79 on other platforms) with live previews, search, filters, and automated ratings out of 100 for concept, uniqueness, design and usability. Not indexed by search engines. |
| [`make-videos-with-claude.html`](make-videos-with-claude.html) | **Make Videos with Claude.** A beginner's guide to making animated videos with Claude Code and Remotion skills: what to install, the one setup prompt, what to type for a first video, how the examples were built, tips and credits. Shows two example videos and the first video the guide walks you through. |
| [`privacy.html`](privacy.html) | What the site collects, which other companies see a visit, and how to ask for a change or removal. |
| [`contact.html`](contact.html) | **Contact.** A form anyone can use to send the site's owner a message (name, email, message). |
| [Batch 91 Portal](https://portal.learning-today.com) | Members-only app for the batch: sign up with the join code, follow each class step by step, track and hand in homework, and discuss with formatted messages, pictures, quoted replies, reactions and @mentions. Members get notifications and emails, and a twice-weekly reminder when they've been away. Admins publish class guides from a form. Source in `portal/`; it is a separate Next.js app on Vercel, not part of the static site. Linked as **Sign-in**, first in every page's menu, and from a card right after the home page hero. |

## Every file

| File | Purpose |
|---|---|
| `index.html` | The landing page (see above). |
| `exam-prep.html` | The Exam preparation page (see above). If the exam date changes, update the `.status` box here and the pinned note on `index.html`. |
| `admin-links.html` | The Links shared in Class page (see above). The file keeps its original name so existing links keep working. |
| `privacy.html` | The privacy page, linked from every page's footer. Says what the site collects (Google Analytics), which other companies see a visit (Google Fonts, the student site previews, outside links), what the contact form does with a message, and how to ask for a change or removal. Update its date whenever the site's data use changes. |
| `contact.html` | The contact form, linked from every page's footer. It posts to the portal's server (`portal/app/api/contact/route.ts`), which emails the message to the address in Vercel's `CONTACT_TO`. At most 5 messages an hour from one network and 20 a day in total. |
| `404.html` | The page GitHub Pages shows for any address that doesn't exist: the site's header and footer with links to the main pages. Not indexed. Every link and file in it is an absolute path (`/theme.css`, `/assets/...`), because it is served at whatever address was asked for. |
| `student-websites.html` | The student websites gallery (see above). Large, because it holds all 210 cards and the five rankings. |
| `make-videos-with-claude.html` | The Make Videos with Claude guide (see above). |
| `theme.css` | The shared design theme used by every page: colour tokens for light and dark mode, the fonts, the header and navigation, buttons and the footer. Changing a colour here changes it everywhere. Each page links it as `theme.css?v=DATE` (and `site.js?v=DATE`); after changing either file, update that date on every page so browsers fetch the new copy instead of a cached one. |
| `site.js` | The one script every page shares, in two parts. **Header:** shows the header links inline when they fit and collapses them into a menu when they do not, and loads a small, self-hosted popover polyfill only in browsers that lack native support. **Motion effects:** below-the-fold sections rise into view as you scroll, the big numbers (home page and Links shared in Class) count up once, and the ranking bars on Student websites fill in. They use the browser's own Web Animations API and IntersectionObserver, with no library and nothing loaded from another site. Content already on screen is never hidden, nothing animates with reduced motion turned on or in browsers without these APIs, and printing shows all content. It never measures the page while it runs (sizes and positions come from ResizeObserver and IntersectionObserver), so loading it doesn't force an extra layout. |
| `assets/logo.png` | The learning-today.com logo as a transparent image, shown in the header of every page on light backgrounds. |
| `assets/logo-dark.png` | The same logo with the navy recoloured cream, so it stays readable on dark backgrounds. The header switches to it automatically in dark mode. |
| `assets/logo-1x.webp`, `-2x`, `-3x` (and `logo-dark-…`) | WebP copies of the two logos at the header's size (123×28) for ordinary, sharp and very sharp screens; each browser loads the one it needs (3–13 KB instead of 21 KB). The PNGs stay as the fallback. `logo.webp` and `logo-dark.webp` are the full-size copies, kept for reference. |
| `assets/previews/*-360.webp`, `-480`, `-640`, `-800` and `*.webp` (960) | WebP copies of each preview image at five widths. The home page tells the browser how wide each picture shows (`sizes`) and it picks the smallest that is sharp enough; the JPGs below stay as the fallback. Made from the JPGs at WebP quality 80. |
| `assets/icon-192.png` | Square 192 px icon: the book-and-arrow mark on a white tile. Used as a browser tab icon on high-resolution screens. |
| `favicon.ico` | The browser tab icon (16, 32 and 48 px versions of the same mark). |
| `apple-touch-icon.png` | 180 px icon used when the site is added to an iPhone or iPad home screen. |
| `assets/og-image.png` | The 1200×630 share picture (logo and "Learn Claude by using it.") that WhatsApp, social sites and chat apps show when a page of the site is shared. Every page names it in its `og:image` tag. |
| `assets/admins/zia-khan.jpg`, `hamzah-syed.jpg` | Square portraits of two class admins, shown beside their names on the Links shared in Class page. Taken from panaversity.org/team. The other admins shown (imran82ali, gullamna920) have no verified public photo and get an initial instead. |
| `assets/previews/coursebook.jpg` | Preview image of the home page of the main coursebook, *The AI Agent Factory*, second edition. |
| `assets/previews/intro-slides.jpg` | Preview image of the first slide of the beginner introductory session, *Agentic AI Engineering*. |
| `assets/previews/class-quest.jpg` | Preview image of *AI Worker Quest*, the Chapter 1 game used in class. |
| `assets/previews/claude-2-practical.jpg` | Preview image of the *Claude & ChatGPT 2.0: the practical* class slides. |
| `assets/previews/coding-agents-practical.jpg` | Preview image of the *Build a website with a coding agent* class slides. |
| `assets/videos/claude-anim.mp4`, `learning-today-promo.mp4` | The two example videos on the Make Videos with Claude page, made with Claude Code and Remotion. Each has a `-poster.jpg` still shown before it plays. |
| `assets/videos/plants-photosynthesis.mp4` | The result video on the same page (how plants make food), with its `-poster.jpg`. |
| `assets/vendor/popover-polyfill-0.5.2.min.js` | The [popover polyfill](https://github.com/oddbird/popover-polyfill) (BSD-3-Clause, licence in `popover-polyfill-LICENSE.txt` beside it), loaded by `site.js` only in older browsers without native popovers. Served from this site instead of a CDN. |
| `files/shaadi-expenses-sheet1.csv` | A small practice spreadsheet an admin shared in class: 12 made-up wedding expense lines with deliberate traps (a repeated line, a cancelled booking, a lowercase event name, pending items) for a checking exercise. Offered as a download from the Links shared in Class page. |
| `CNAME` | Tells GitHub Pages to serve this repo at `learning-today.com`. Do not delete it. |
| `robots.txt` | Tells search engines to skip the student websites page, the `portal/` source, `docs/`, `tools/` and `data/`, and where the sitemap is. |
| `sitemap.xml` | Lists the pages search engines should index (home, Links shared in Class, Make Videos with Claude, privacy and contact). Update `lastmod` when a page changes, and add any new page here. |
| `.gitignore` | Keeps `.env` files (which hold keys) and `node_modules` out of the repository. |
| `.nojekyll` | Tells GitHub Pages to publish the files as they are, without running Jekyll. |
| `README.md` | This file. |
| `portal/` | The Batch 91 Portal app (Next.js + Supabase), deployed to Vercel with Root Directory `portal`. GitHub Pages also publishes these source files as plain files; that is harmless (no secrets) and `robots.txt` keeps them out of search. See [`portal/README.md`](portal/README.md). |
| `docs/` | Design and build plan for the portal (`docs/superpowers/`), and [`docs/student-gallery.md`](docs/student-gallery.md), the rules the student gallery generator must follow. Kept out of search by `robots.txt`. |
| `tools/gallery/` | The student gallery generator: `extract.mjs` (chat export, `.zip` or `.txt` → links; run by the session on an attached export, or on the owner's PC), `measure.mjs` (Playwright and axe-core), `queue.mjs` and `record.mjs` (judging by a Claude Code session), `build.mjs` (scores, page, counts, checker), `template.html`, `lib/` and its tests (`npm test`). Runbook: `.claude/skills/student-gallery/SKILL.md`. |
| `data/gallery/` | The gallery's saved state, public: `links.json` (links and posting dates), `scores.json` (measurements, judgments and one kind sentence per site), `anchors.json` (reference sites for judging), `removed.json` (links students asked to remove, and links that aren't student sites). Kept out of search by `robots.txt`. |
| `tools/check-student-gallery.mjs` | Checks that `student-websites.html` is consistent (counts, scores, ranks, tables, and the totals on the home page and in this README). Run `node tools/check-student-gallery.mjs` after regenerating the gallery; the portal's unit tests run it too. Kept out of search by `robots.txt`. |
| `.github/dependabot.yml` | Dependabot's routine updates for the portal's npm packages (once a month, minor and patch updates in one grouped pull request, majors separately), the gallery generator's packages and the GitHub Actions. Security fixes come straight away through the repo's Dependabot security updates setting. |
| `.github/workflows/ci.yml` | Checks on every pull request: the gallery checker and the generator's tests; the portal's type check, ESLint, unit tests and production build. The portal's database and browser tests run there when started by hand. |
| `.claude/skills/student-gallery/SKILL.md` | The step-by-step runbook a Claude Code session follows to regenerate the student gallery from a WhatsApp export. |
| `CLAUDE.md` | Short notes Claude Code reads automatically in this repo: how to regenerate the gallery, testing in cloud sessions, and the rules for migrations and updates. |

## Where the content comes from

- **Course details:** the PIAIC programme page ([piaic.org](https://www.piaic.org)) and the Panaversity exam page for PCAO-F, which is also the source for the Exam preparation page.
- **Links shared in Class and the Batch 91 timeline:** an export of the class WhatsApp group (27 Dec 2026). Each link was matched to the conversation around it, and each document was opened and summarised.
- **Student websites:** links students posted in the same group (export of 24 Dec 2026), plus one site added on request that was shared outside it. Titles and descriptions come from each site's own public page.
- **Ratings:** each site was opened in headless Chrome at desktop and phone width and measured. The scores are **automated estimates, not a teacher's grade**. They read what a page does, not the effort or learning behind it.

The Links shared in Class page is made by scripts kept outside this repository, because they work from the raw chat export. The student gallery is generated in this repository (`tools/gallery/`) from a links-only file; it must follow [`docs/student-gallery.md`](docs/student-gallery.md), and every regenerated gallery must pass `node tools/check-student-gallery.mjs`.

## Privacy

The static site has no accounts; its one form is the contact form, which emails the owner and stores no message. The Batch 91 Portal does: what it stores, where, and who can see it is explained in the portal section of [`privacy.html`](privacy.html#portal).

The raw chat export is **not** in this repository, and nothing from it that identifies a student is published: no phone numbers, no poster names, no emails. Phone numbers and emails that a student put on their own site are stripped from descriptions. Student names that appear are the ones those students put in their own public site titles.

## Running it locally

There is no build step and nothing to install. Open `index.html` in a browser, or serve the folder:

```bash
python -m http.server 8000
# then visit http://localhost:8000
```

No outside code runs on the pages except Google Analytics, which isn't loaded at all for visitors whose browser sends Global Privacy Control or Do Not Track: the animations are in `site.js`, and the popover polyfill that older browsers need is served from this site (`assets/vendor/`). Fonts (Oswald for headings, Inter for text) load from Google Fonts without blocking the first paint. Offline, the pages still work, just without the web fonts. The student gallery shows live previews of each student's site, so it needs an internet connection.

## Hosting and domain

Hosted free on **GitHub Pages** from the `main` branch, root folder. DNS is at GoDaddy:

| Type | Name | Value |
|---|---|---|
| A | `@` | `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` |
| CNAME | `www` | `tskhan.github.io` |

HTTPS is enforced, and the certificate renews itself. A push to `main` redeploys the site in about a minute.

## Keeping it healthy

- **How changes go live:** every change is a pull request into `main`. Merging it redeploys learning-today.com (GitHub Pages, about a minute) and the portal (Vercel, a minute or two; Vercel also builds a preview of each pull request). Portal database changes are SQL files run once on the live project (Supabase SQL Editor), before or after the merge as the file says.
- **GitHub security features** (repo Settings → Advanced Security): CodeQL code scanning (default setup, runs on every push and pull request), secret scanning with push protection, Dependabot alerts and security updates, and private vulnerability reporting.
- **Package updates:** [`.github/dependabot.yml`](.github/dependabot.yml) opens the portal's routine updates on the 1st of each month (minor and patch grouped, majors separately); security fixes arrive straight away. Test each one before merging, as described in [`portal/README.md`](portal/README.md#updating-packages). TypeScript major updates are held back until `typescript-eslint` supports TypeScript 7.
- **Weekly:** after each Sunday class, add its guide in the portal (Admin → Classes → New class → Published). Publishing emails the members automatically; Admin → Classes shows when. Then add a row to the "Batch 91, so far" table on the home page and update "Last class update". If a Sunday has no class, add a greyed-out "No class" row for it instead (as for 29 Nov).
- **Free plans:** Supabase pauses a free project after 7 days with no visits; if the portal stops loading after a quiet week, open the Supabase dashboard and click **Restore project**. Its free storage holds about 1 GB of pictures (roughly 4,000). Resend's free plan sends 100 emails a day and 3,000 a month. Class, reply, reminder and contact-form emails all count, which is plenty while the batch is under 100 members.
- **Secrets** live only in Vercel's environment variables (`SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `CRON_SECRET`, `RESEND_WEBHOOK_SECRET`, and the owner's address `CONTACT_TO`, all marked Sensitive) and in Supabase's SMTP settings, never in this repository.

## Design and technical notes

- One shared theme across every page: light grey grounds (near black in dark mode), charcoal ink, one orange accent, condensed uppercase Oswald headings and Inter text. Green marks student work.
- Light and dark mode follow the device setting, using `color-scheme` and `light-dark()` with a media-query fallback.
- The header uses a native popover for the narrow-screen menu. Links shared in Class and Student websites sit together under a Class resources dropdown (a `details` element), second in the menu after Sign-in. On wide screens the header row is padded so it lines up with the 1024px content column. All animation respects `prefers-reduced-motion`.
- Animation is layered: small CSS animations for the hero entrance, the hero's typing demo, the menu and the cards on Links shared in Class; the Web Animations API (in `site.js`) for scroll reveals, count-ups and ranking bars. The filterable card grid on Student websites is left unanimated so it never clashes with search and filters.
- Previews of the class documents are screenshots, so they do not update if the originals change.

## Credits

Course material belongs to its authors: *The AI Agent Factory* by Zia Khan and co-authors (Panaversity), and the class slides and game by the Batch 91 teachers. Student websites belong to the students who made them. Admin portraits belong to their owners and come from panaversity.org.
