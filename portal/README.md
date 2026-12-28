# Batch 91 Portal

The members-only portal for PIAIC Batch 91 at **https://portal.learning-today.com**. Students sign up with the batch join code, follow a catch-up guide for every class (what was discussed, the material, homework with deadlines and hand-in links), track their reading and homework on a dashboard, and talk in one discussion space with reactions, @mentions, search and marked answers. Members get notifications and emails (new class guides; replies, quotes and mentions), and a twice-weekly reminder when they've been away. Admins publish class guides, see hand-ins and manage members.

- **Going live / setting up a new project:** [`SETUP.md`](SETUP.md), click-by-click for Supabase, Resend, Vercel and DNS.
- Original design and build plan: [`../docs/superpowers/specs/2026-11-22-batch-portal-design.md`](../docs/superpowers/specs/2026-11-22-batch-portal-design.md) and [`../docs/superpowers/plans/2026-11-22-batch-portal.md`](../docs/superpowers/plans/2026-11-22-batch-portal.md) (historical: they describe the first version; this README describes the code as it is now).

## What it does

**Students**
- **Join and log in:** join with the batch join code (checked on the server; after 10 wrong codes from one network in 15 minutes, sign-up pauses there), then **confirm the email address** with the code or the link we email (the account stays inactive until then; a new code can be sent once a minute, and asked for up to 10 times in 15 minutes from one network; the answer never says whether an email has an account. Resetting the password also confirms the email; logging in before confirming sends one), log in (after 10 wrong passwords for one account, or 50 for any accounts, from one network in 15 minutes, logging in pauses there; `lib/login-throttle.ts`), reset a forgotten password by email. **Password strength:** joining and setting a new password ask for the password twice and show a strength bar (Weak, Average, Strong) and a checklist while typing (at least 10 characters, uppercase and lowercase letters, a number, a symbol, no common words like "password" or runs like "1234"). It's advice only: any password of 8 characters or more is accepted, so nobody gives up on joining; only a mismatch between the two boxes holds the form back (`lib/password.ts`, `app/components/PasswordFields.tsx`). **Time limits:** the sign-in forms (join, log in, email code, forgot and new password) time out 10 minutes after the page opened (or their last answer) and ask again, keeping what was typed except passwords; a new password can be chosen only in the browser that opened the reset link, within 15 minutes (`lt_recovery`), so a signed-in browser left open can't be used to change it; a signed-in member is signed out after 30 minutes without typing, clicking or scrolling, with a warning dialog a minute before, and returns to the same page after logging in again. The sign-in pages show a large learning-today logo beside the form on wide screens.
- **New class guides:** members get an email the first time a class guide is published (summary, homework, a link), unless they turn it off in Profile; the class shows a **New** badge, and the dashboard a banner, for a week or until they review it.
- **Dashboard:** "Welcome, Name" on the day they join and "Welcome back, Name" after that; overdue and due-next homework, optional catch-up homework for late joiners, the class list, and the latest discussions in a side column.
- **Classes:** every published class with Reviewed / Not reviewed and homework progress, and a **Your progress** card (reading and homework bars, what to do next).
- **Class guide:** what was discussed, the material, homework with deadlines, hand-in links and a private note, "I've reviewed this class", classmates' work, and the class's question thread beside the guide on wide screens.
- **Discussions:** threads with reply counts, pinned threads, class badges and quick links to every class's question thread. Authors edit or delete their own posts. **What's new:** discussions with replies you haven't seen show **N new** (and someone else's new discussion **New**), and open at a "New since your last visit" line. **Answers:** the asker (or an admin) can mark one reply as the answer; it's highlighted, summarised under the question, and the list shows **✓ Solved**. Filters: All, Unanswered (no replies yet), Solved, Mine (discussions you started). **Search** looks through titles, questions and replies, and each discussion has a **topic** (General, Homework help, Exam preparation, Tools & setup, Share your work) to filter by. **Exam preparation** is an area of its own: a card on the dashboard and at the top of Discussions opens just the exam discussions, where anyone can ask or share. The list shows 50 at a time, with **Show more**. **Reactions:** 👍 ❤️ 😂 🙏 💡 on the question and on every reply; hover a reaction to see who reacted. **@mentions:** typing @ in a message suggests classmates; the person named gets a notification. **Drafts:** a half-written reply or new discussion is kept in the browser until it's posted or discarded. Authors show with their initials in a coloured circle.
- **Notifications:** when someone replies to your discussion, quotes you or @mentions you, the bell in the menu (Notifications) shows a count and the Notifications page lists it; you also get an email, unless you turn reply emails off in Profile.
- **Progress reminders:** every Monday and Thursday at 6 pm (Pakistan time), students who haven't signed in for more than two days get an email listing the classes they've reviewed and haven't, and homework not yet marked done (overdue, to do, and optional catch-up), with links. Nobody gets one with nothing left to do, or twice in a row if the job repeats. Each email has an **Unsubscribe** link (it asks first, so link scanners can't unsubscribe anyone) and a one-click unsubscribe header for Gmail and other mail apps; reminders can also be turned off and on in Profile.
- **Undeliverable addresses:** when Resend reports that an email to a member bounced for good, or that they marked one as spam, the portal turns all that member's emails off (to protect the sending domain's reputation) and says so on their Profile; Admin → Members shows **Email bounced** or **Marked as spam**.
- **Writing a message:** a formatting-as-you-type editor (bold, italic, underline, strikethrough, lists, quote, code, links) and up to 4 pictures per message, pasted (Ctrl+V), dropped or picked with 📎. Pictures are shrunk in the browser (1600 px, WebP) before upload, which also drops hidden details such as location, and are shown under the message; a reply can be pictures only. Hovering a picture shows a magnifier; clicking opens it large in the page (← → between pictures; Esc, a click outside or × closes).
- **Replying to a particular message:** Reply on any reply quotes it (author and first line) at the top of the new reply, linking back to it, like WhatsApp; if the original is deleted the quote says so.

**Admins** (Admin in the menu)
- Publish, edit, unpublish and delete class guides, with the same editor and pictures for "What was discussed" (with headings) and each homework's instructions. Saving is all-or-nothing.
- See who handed in what; manage members (make admin, remove and restore, one-time reset link, delete for good); change the join code (at least 10 characters).

Deleting asks in the portal's own dialog (never the browser's pop-up). One-click buttons (Publish, Pin, Delete, Remove, Reviewed, Undo) show a message if they can't do their job, and forms keep what was typed when something is refused. All dates are shown and entered in Pakistan time.

## How it's built

| Part | Details |
|---|---|
| App | **Next.js 16.5** (App Router, TypeScript, React 19.3, `proxy.ts`), deployed on **Vercel** with Root Directory `portal`. Plain CSS in `app/globals.css`, using the main site's colours and fonts. |
| Data and logins | **Supabase**: Auth for accounts, Postgres for data, through `@supabase/ssr` and `@supabase/supabase-js`. Password-reset emails go out through **Resend** (Supabase's SMTP settings); email-confirmation codes, new-class emails and reply, quote and mention emails through Resend's API (`lib/email-confirmation.ts`, `lib/confirm-email.ts`, `lib/notify.ts`, `lib/class-email.ts`, `lib/reply-notify.ts`, `RESEND_API_KEY`); new-class emails are sent after the admin's save has answered (`after()`), once per class (`classes.notified_at`). Progress reminders are sent by a **Vercel cron job** (`vercel.json`: Mondays and Thursdays 13:00 UTC) calling `/api/cron/reminders`, which only answers with `CRON_SECRET` (`lib/reminders.ts`, `lib/reminder-email.ts`; who's due comes from `reminder_recipients()`, which reads sign-in times from Supabase Auth; unsubscribe links are signed with the server's secret key, `lib/unsubscribe.ts`). The secret key is only used on the server (`lib/supabase/admin.ts` is `server-only`). |
| Rules | Enforced **in the database** as well as in the app: row-level security on every table, column-level grants (hand-in notes are readable only by their author), picture lists (at most 4, members' own uploads only), quoted replies in the same discussion only, and triggers for the posting limit, required hand-in links, class question threads (opened on publish, hidden while a class is a draft, renamed on renumbering, closed on delete) and edit marks. New accounts start as removed; only the join form activates them. Saving a class goes through one `save_class_with_images()` function, in one transaction. |
| Editor and Markdown | **Tiptap 3.35** (`@tiptap/react`, `starter-kit`, `markdown`, pinned) in `app/components/ComposerEditor.tsx` (with its toolbar in `ComposerToolbar.tsx`), loaded separately by `Composer.tsx` so the editor's code doesn't slow the first view, saving **Markdown**. Unsent text is kept per member in the browser (`lib/drafts.ts`). On the server it's rendered with `marked` 18 and sanitised with `sanitize-html` (`lib/markdown.ts`): no scripts, images or styles, only http(s) and mailto links; `<u>` is allowed for underline. |
| Pictures | A private **Supabase Storage** bucket, `post-images`: each member uploads into, and can read, only their own folder (admins read all); the uploader or an admin deletes. Pictures are shown through signed links that last an hour (`lib/images-server.ts`), and their files are deleted with the message, discussion or class (or when removed in an edit). Uploads go through a server action (`app/actions/images.ts`, 2 MB request limit), which checks the file really is a PNG, JPEG or WebP picture (not just what the browser says) and allows 40 uploads an hour per member. Twice a week, with the reminder cron job, pictures nothing uses (over two days old and not in any message, class or homework) are deleted (`unused_images()`, `sweepUnusedImages`); that run also keeps a free Supabase project from pausing. |
| Security headers | Every response refuses to be framed by other sites and sends nosniff, referrer, permissions and HTTPS-only (HSTS) policies (`next.config.ts`). Every page also gets a **Content-Security-Policy** with a fresh nonce per visit (`lib/csp.ts`, set in `proxy.ts`): only the portal's own scripts run, injected markup can't run code, and pictures load only from the portal and Supabase. So every page is rendered per visit (`connection()` in the root layout). |
| Time limits | `lib/signed-time.ts` (HMAC-signed timestamps, keyed from the server's secret key), `lib/form-limit.ts` (10-minute sign-in forms: hidden `form_ts` field, `withinFormLimit()` around each action), `lib/session-idle.ts` and `proxy.ts` (signed `lt_seen` cookie; over 30 minutes idle, or no valid cookie because more than a day has passed, signs this browser out to `/login?timeout=1`, on the new-password page too; a reset link also sets a signed `lt_recovery` cookie, needed to choose the new password within 15 minutes), `app/components/SessionTimeout.tsx` (activity pings to `/api/session/ping`, warning dialog; the portal's tabs share the time of the last activity, so an idle tab never signs out one in use) and `FormStamp.tsx`. |
| Tests | **Vitest 5** (with Vite 8) for unit and database tests, **Playwright 1.65** for browser tests on desktop and phone, and the **Supabase CLI 3.5** for the local database. |

### The database (`supabase/migrations/`)

Fifteen tables: `profiles`, `classes`, `class_materials`, `homework`, `class_reviews`, `homework_status`, `threads`, `posts`, `thread_reads` (when each member last read each discussion; private), `notifications` (reply and quote notices made by a trigger, and @mention notices made by the server; private), `reactions` (emoji on discussions and replies; members add and remove only their own), `settings` (the join code; only the server can read it), `signup_attempts` (wrong join codes, kept 24 hours; only the server can use it), `login_failures` (wrong passwords by network address and hashed email, kept 24 hours; only the server can use it) and `email_problems` (addresses Resend reported as bouncing or as marking email spam; only the server can use it). Pictures are listed in `threads.images`, `posts.images`, `classes.summary_images` and `homework.images`; the files live in the `post-images` storage bucket.

| File | What it adds |
|---|---|
| `20261122000001_schema.sql` | Tables, grants, row-level security, triggers |
| `20261122000002_seed.sql` | Classes 1–6 and the starting join code |
| `20261123000001_explicit_grants.sql` | Lets the server's secret key use the tables (newer Supabase projects need this) |
| `20261123000002_security_hardening.sql` | Join-code attempt log, new accounts start removed, private hand-in notes |
| `20261124000001_portal_improvements.sql` | `save_class()` (dropped later, in `20261213000002`), hidden draft-class threads, renaming threads on renumbering |
| `20261124000002_rich_posts.sql` | Pictures (columns, the `post-images` bucket and its rules), quoted replies, picture-only replies, `save_class_with_images()` |
| `20261124000003_class_notifications.sql` | `classes.published_at` (New badge), `classes.notified_at` (each class emailed once; old classes count as done), `profiles.email_new_classes` (the Profile switch) |
| `20261124000004_picture_cleanup.sql` | Members read only their own picture files, removed members can't delete pictures, and `unused_images()` for the clean-up |
| `20261129000001_discussion_activity.sql` | Unread markers (`thread_reads`, `thread_activity()`, `mark_thread_read()`, `profiles.reads_since`), reply and quote notifications (`notifications` and its trigger, `profiles.email_replies`), and the answer to a discussion (`threads.answer_post_id`, `set_thread_answer()`) |
| `20261130000001_discussion_extras.sql` | Topics for discussions (`threads.topic`), reactions (`reactions`), and @mention notifications (a third `notifications.kind`). Run it **before** merging the matching app change |
| `20261201000001_progress_reminders.sql` | Progress reminder emails: `profiles.email_reminders` (the Profile switch and unsubscribe), `profiles.reminded_at` (no repeats), and `reminder_recipients()` (server only). Run it **before** merging the matching app change |
| `20261202000001_security_audit.sql` | Security audit, 30 Nov 2026: trigger functions can no longer be called through the Data API, visitors can't call `is_admin()` / `is_active_member()`, and the failed login log (`login_failures`). Run it **before** merging the matching app change |
| `20261203000001_foreign_key_indexes.sql` | Six indexes the Supabase performance advisor suggested (for deleting classes, discussions, replies and accounts). Safe to run any time |
| `20261204000001_email_problems.sql` | `email_problems`: bounces and spam complaints Resend reports, which turn a member's emails off (server only). Run it **before** merging the matching app change |
| `20261213000001_uploads_through_server.sql` | Members can no longer upload straight to the `post-images` bucket: every picture goes through the portal's server and its checks. Run it **after** merging the matching app change |
| `20261213000002_draft_class_gaps.sql` | Reactions and homework ticks follow draft-class visibility, `post_in_thread()` checks the caller, and the unused `save_class()` is dropped. Run it **before** merging the matching app change |
| `20261213000003_counts_and_triggers.sql` | Counts for the admin pages done in the database (`admin_member_counts()`, `admin_class_handin_counts()`), `thread_activity(ids)` for one page of discussions, `user_emails()` and `user_id_by_email()` (server only), picture changes mark a message edited, class question threads belong to the portal, and three indexes. Run it **before** merging the matching app change |
| `20261213000004_draft_and_bounce_rules.sql` | Homework ticks can't be moved to other homework or changed on draft classes, and students don't see ticks on draft classes; discussions link only to published classes (admins: any); read markers only for discussions that exist; a member whose address bounced can't turn emails back on (`keep_bounced_emails_off()`). Run it **before** merging the matching app change |
| `20261226000001_exam_preparation_topic.sql` | Adds the Exam preparation topic for discussions. Run it **before** merging the matching app change |

Each file says at the top whether to run it in the live project's SQL Editor **before or after** merging the matching code. Never edit a file that has already run; add a new one.

## Folder map

| Path | What it is |
|---|---|
| `app/(auth)/` | Log in, join the batch, confirm the email (`verify-email/`), forgot and reset password (`actions.ts` has the server actions) |
| `app/(auth)/unsubscribe/` | Where a reminder email's Unsubscribe link lands (no sign-in needed; asks before unsubscribing) |
| `app/auth/confirm/` | Opens password-reset links |
| `app/api/` | Small endpoints: `session/ping` (activity for the idle sign-out), `notifications/count` (the bell), `cron/reminders` (the twice-weekly reminders, called by Vercel with `CRON_SECRET`), `contact` (the contact form on learning-today.com, emailed to `CONTACT_TO`), `unsubscribe` (one-click unsubscribe from mail apps) and `resend/webhook` (bounce and spam reports from Resend, signed with `RESEND_WEBHOOK_SECRET`) |
| `app/(member)/` | Everything behind the login: dashboard (`page.tsx`), `classes/`, `discussions/`, `notifications/`, `profile/`, `admin/` |
| `app/components/` | Header and nav, thread view, the message editor with pictures (`Composer`), pictures in messages and the in-page viewer (`PostImages`, `ImageGallery`), dialogs on the native `<dialog>` (`Modal`, `ConfirmButton`), homework control, progress card, the error banner (`FlashError`), reactions (`ReactionBar`), initials avatars (`Avatar`), the reply box (`ReplyForm`), the new-password boxes with the strength bar (`PasswordFields`), the idle sign-out warning (`SessionTimeout`), forms (`SubmitButton`, `FormMessage`, `FormStamp`, `useKeptActionState`, which keeps what was typed when a form is refused) |
| `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx` | The portal's own pages for a page that fails to load and for an address that doesn't exist |
| `app/(member)/admin/AdminNav.tsx` | The tabs across the admin pages (Classes, Hand-ins, Members, Settings) |
| `app/(member)/error.tsx`, `app/(member)/not-found.tsx` | The same pages for members, shown inside the portal's header and menu |
| `app/actions/` | Server actions shared across pages: picture upload and discard (`images.ts`) |
| `lib/` | `auth` (member and admin guards), `progress` and `status` (due, overdue, catch-up), `greeting`, `flash` (error codes and messages), `csp` (the Content-Security-Policy), `signed-time`, `form-limit` and `session-idle` (time limits), `email-address`, `signup-throttle` and `login-throttle` (limits on wrong join codes and wrong passwords), `password` (the strength rules, as advice), `markdown` (rendering and quote excerpts), `drafts` (unsent text kept per member in the browser, cleared on logging out, on the idle sign-out and when the login page opens), `batch-key` (idempotency keys for email batches), `images` and `images-server` (picture rules, signed links, clean-up), `shrink-image` (in the browser), `notify` and `class-email` (the new-class email and sending it once), `email-confirmation` and `confirm-email` (the join confirmation code, its email and activating the account), `reply-email` and `reply-notify` (reply, quote and @mention notices and emails), `mentions` (finding @Names in a message and suggesting classmates), `reactions` (the emoji and topic lists), `reminders` and `reminder-email` (the twice-weekly progress reminder), `unsubscribe` and `unsubscribe-server` (signed unsubscribe links), `resend-webhook` and `email-problems` (checking Resend's signed bounce reports and turning emails off), `resend` (sending a batch with a timeout and an idempotency key), `user-emails` (members' addresses in one query), `site-url`, `ids` (safe ids from URLs and forms), `all-rows` (reading past the 1,000-row limit), `time`, `limits`, `errors`, `forms`, `database.types` (generated by `npm run db:types`; don't edit) and `supabase/` clients |
| `proxy.ts` | Refreshes the login cookie, sends signed-out visitors to `/login`, and sets each page's Content-Security-Policy |
| `supabase/` | Local stack config (`config.toml`), the reset-email template and the migrations |
| `tests/unit/` | Logic, plus checks on the main site: menu links and the student gallery (`../tools/check-student-gallery.mjs`) |
| `tests/db/` | Every database rule and trigger, against the local stack |
| `tests/e2e/` | Browser tests of every flow (Playwright). Emails (confirmation codes, class guides, replies and mentions, reminders) go to a stand-in for Resend on port 54399 (`tests/helpers/resend-standin.mjs`, started by `playwright.config.ts`; tests read it through `tests/helpers/outbox.ts`), never to the real service. |
| `tests/helpers/` | Test members and classes (`members.ts`), the local inbox (`mailpit.ts`), and generated PNG pictures (`png.ts`) |

## Running it locally

Needs Node 22 or later (`engines` in `package.json`) and Docker (only for the local database; the live portal doesn't use Docker). Locally no emails are sent unless you set `RESEND_API_KEY` in `.env.local`; without it, publishing just skips the email and Admin → Classes offers **Email members**. The reminder job (`/api/cron/reminders`) also needs `CRON_SECRET`.

```bash
npm install
npm run db:start      # local Supabase: database, logins, email inbox
npm run env:local     # writes .env.local from the local stack
npm run dev           # http://localhost:3000
```

Local sign-up code: `batch91-change-me`. Emails (password resets) land in the local inbox at http://127.0.0.1:54324. Make yourself admin locally with:

```bash
docker exec supabase_db_learning-today-portal psql -U postgres -c "update profiles set role='admin' where id=(select id from auth.users where email='you@example.com');"
```

In a Claude Code cloud container: start Docker first with `nohup dockerd > /tmp/dockerd.log 2>&1 &` (Docker can stop between runs; if tests suddenly fail with `ECONNREFUSED 127.0.0.1:54321`, start it again, then `npx supabase stop`, `npm run db:start`, `npm run db:reset` and `npm run env:local`). `npm run db:start` pulls images from Docker Hub, runs Storage for pictures, and skips the services the portal doesn't use (Realtime needs IPv6, which the container lacks, so `supabase/config.toml` turns it off). If Docker Hub answers "429 Too Many Requests", wait and try again later.

## Tests

```bash
npm run test:unit   # logic and main-site checks, a few seconds
npm run test:db     # database rules and triggers (needs db:start)
npm run test:e2e    # browser flows; starts the dev server itself
npm test            # all three
npm run db:reset    # re-apply all migrations to a clean local database
npm run db:types    # regenerate lib/database.types.ts from the local database
npm run lint        # type check and ESLint
```

The Supabase clients are typed from the database (`lib/database.types.ts`, generated; don't edit it by hand). After adding a migration, run `npm run db:reset` and `npm run db:types` and commit the new types with the migration.

GitHub Actions (`../.github/workflows/ci.yml`) runs the type check, ESLint, the unit tests and a production build on every pull request. The database and browser tests run there only when started by hand (**Actions → CI → Run workflow**), which also checks that the generated types are up to date; if a browser test fails there, its screenshot and trace are kept for a week (the run's `playwright-results` artifact; open the trace with `npx playwright show-trace`). A new push to a pull request cancels its running checks, but runs on `main` and runs started by hand are never cancelled. Locally nothing is recorded.

The browser tests need Playwright's Chromium (`npx playwright install chromium`). Where another Chromium is already installed, as in Claude Code cloud containers, point at it instead:

```bash
PW_CHROMIUM_PATH=/opt/pw-browsers/chromium npm run test:e2e
```

## Updating packages

Dependabot (`../.github/dependabot.yml`) opens pull requests for this folder: security fixes as soon as they're published, and routine updates on the 1st of each month (minor and patch updates grouped into one pull request, major ones separately). TypeScript major updates are held back until `typescript-eslint` supports TypeScript 7.

Before merging one, check it out (or merge it into a copy of `main`) and run `npm ci`, `npm run lint`, `npm test` and `npx next build`. Vercel also builds a preview of each pull request. This project installs with `legacy-peer-deps` (`.npmrc`), so a package that newly needs a peer dependency must have it added to `package.json` explicitly (as `vite` was for Vitest 5).

## Changing the database

Add a new file in `supabase/migrations/`, say at the top whether it runs before or after the code is merged, test it with `npm run db:reset && npm run test:db`, then run the same SQL in the Supabase SQL Editor for the live project, in date order. Add the file to the table above and to `SETUP.md`.
