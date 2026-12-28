# Contact form implementation plan

**Goal:** a public contact form on learning-today.com that emails the owner.
**Architecture:** the static page posts `FormData` with `fetch` to `POST https://portal.learning-today.com/api/contact`, which checks it, counts it in `signup_attempts` (no migration needed) and sends one email through `lib/resend.ts`.
**Spec:** `docs/superpowers/specs/2026-12-28-contact-form-design.md`

## Review focus
- Line breaks: `FormData` sends CRLF, so a message at the 5,000 limit must still be accepted.
- Line breaks in a name must not reach the subject.
- An address such as `a@b.com,c@d.com` must be refused (it becomes the Reply-To).
- Resend failing: the visitor gets an error, keeps the text, and the try isn't counted.
- Error answers need the CORS header too, or the page can't read them.

## Tasks
- [x] 1. `portal/lib/contact.ts`: `readContact(FormData)` and `buildContactEmail(message, to)`; `tests/unit/contact.test.ts`.
- [x] 2. `portal/lib/contact-throttle.ts`: `claimContactSlot(admin, ip)`, `releaseContactSlot(admin, id)`; `app/api/contact/route.ts`; `/api/contact` made public in `lib/supabase/proxy.ts`; `CONTACT_TO` in `.env.example` and `playwright.config.ts`.
- [x] 3. `contact.html`, footer links on every page and the gallery template, `sitemap.xml`; `tests/e2e/contact.spec.ts`, `tests/unit/site-links.test.ts`.
- [x] 4. `privacy.html`, READMEs and SETUP.md.
