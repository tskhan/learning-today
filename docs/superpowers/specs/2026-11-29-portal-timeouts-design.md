# Portal: time limits on signed-in sessions and sign-in forms

Date: 29 November 2026. Status: chosen by the owner in conversation (30 minutes idle, 10-minute forms).

## Why
A portal left open on a shared computer, or a sign-in form left half-filled, shouldn't stay usable for hours.

## Signed-in members: sign out after 30 minutes without activity
- **Server:** `proxy.ts` keeps a signed, httpOnly cookie with the time of the member's last request (`lib/session-idle.ts`). If more than 30 minutes have passed, it signs the member out and sends them to `/login?timeout=1&next=…`, so after logging in they go straight back.
- **Browser:** the member area tracks typing, clicks and scrolling (`app/components/SessionTimeout.tsx`). While someone is active it pings the server every few minutes (`/api/session/ping`), so writing a long reply never times out. After 29 minutes with no activity, the portal's own dialog says "You'll be signed out in 1 minute" with **Stay signed in** and **Sign out**. At 30 minutes it signs out and shows "You were signed out after 30 minutes without activity" on the login page.

## Sign-in forms: 10 minutes
- Forgot password, join, log in, the email code page (code and "Send a new code") and choosing a new password carry a signed timestamp in a hidden field (`lib/form-limit.ts`).
- Sent more than 10 minutes after the page was opened (or after the form's last answer), the form is refused: "This page timed out after 10 minutes. Please try again." What was typed is kept (never passwords), and the reply carries a fresh timestamp, so trying again works.
- A note also appears on the page once 10 minutes have passed.

## Details
- Timestamps and the idle cookie are signed (HMAC-SHA256, keyed from the server's secret key), so they can't be edited to stretch the time.
- No database change; nothing for the owner to set up.
