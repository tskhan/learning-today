# Portal: confirm the email address on joining

Date: 29 November 2026. Status: approved by the owner in conversation.

## Why

The join form creates accounts with the email already marked confirmed and signs the person straight in, so a mistyped or made-up address works. The owner wants every new account to prove it owns its email before it can use the portal.

## Approach (approved)

Our own confirmation email through Resend, the same way as the new-class emails, rather than Supabase's built-in "Confirm email" setting. The built-in option would need dashboard changes, a custom template and gives only a link. Ours needs no dashboard change, and offers both a code and a link.

## Behaviour

1. **Join form:** the join code is checked first, as now. Then the account is created **unconfirmed**, marked `app_metadata.joined_with_code = true` (only the server can set it). Its profile stays `removed`, as every new account already does.
2. **The email:** it contains a code (6 to 10 digits, set by the Supabase project; the live project sends 8) and a "Confirm my email" link (both come from Supabase `generateLink({ type: "magiclink" })`). The person lands on `/verify-email`, which says "Check your email" and offers **Send a new code** (at most one a minute per account).
3. **Confirming:** entering the code (`verifyOtp` with type `email`) or opening the link (`/auth/confirm?token_hash=…&type=email`) confirms the email and signs the person in. The server then activates the profile, but only if the account has `joined_with_code` and has never been activated before (`app_metadata.activated_at`). They land on the dashboard ("Welcome, Name").
4. **Logging in before confirming:** Supabase answers `email_not_confirmed` only after checking the password, so a wrong password still says "Email or password is wrong". With the right password, a fresh code is sent and the person goes to `/verify-email`.
5. **Admin → Members:** a removed profile whose email isn't confirmed shows **Waiting for email**.
6. **Existing members** are already confirmed and unaffected. Codes work once and expire after an hour (Supabase defaults); a newer code replaces an older one.
7. **No `RESEND_API_KEY`:** in production, sign-up says the confirmation email couldn't be sent and the person can try **Send a new code** later. In local development the code is printed in the server log instead.

## Constraints

- No database migration: profiles already start removed, and the flags live in Supabase Auth `app_metadata`.
- Browser tests must never reach the real Resend: the Resend stand-in moves from `notifications.spec.ts` into a shared helper that runs for every browser test (port 54399), with a way for tests to read the emails it received.
- Use the portal's own forms and banners; no browser pop-ups.
