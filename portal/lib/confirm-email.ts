/**
 * True for a code as Supabase sends it: digits only, 6 to 10 of them (the length is a project
 * setting; the live project uses 8). Spaces are ignored.
 */
export function isConfirmationCode(code: string): boolean {
  return /^\d{6,10}$/.test(code.replace(/\s+/g, ""));
}

/** At most one confirmation code a minute per account. */
export const CONFIRM_RESEND_SECONDS = 60;

/** True when another code may be sent, given when the last one went out (an ISO time, or nothing). */
export function canSendAnotherCode(lastSentAt: string | null | undefined, now = Date.now()): boolean {
  if (!lastSentAt) return true;
  return now - Date.parse(lastSentAt) >= CONFIRM_RESEND_SECONDS * 1000;
}

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/**
 * The "confirm your email" message sent after joining: a code to type on the portal and a
 * link that does the same. Plain and short, like the class emails.
 */
export function buildConfirmEmail({ name, code, link }: { name: string; code: string; link: string }): { subject: string; text: string; html: string } {
  const subject = "Confirm your email for the Batch 91 Portal";
  const text = [
    `Hi ${name},`,
    "",
    "Welcome to the Batch 91 Portal. To finish joining, enter this code on the portal:",
    "",
    code,
    "",
    `Or open this link: ${link}`,
    "",
    "The code and the link work once and expire in an hour.",
    "If you didn't join the Batch 91 Portal, you can ignore this email.",
  ].join("\n");
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;padding:24px 12px;background:#ededed;font-family:Arial,Helvetica,sans-serif;color:#222222;">
<div style="max-width:520px;margin:0 auto;background:#f6f6f6;border:1px solid #cfcfcf;border-radius:8px;padding:24px;">
<h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;">Confirm your email</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:1.55;">Hi ${escape(name)}, welcome to the Batch 91 Portal. To finish joining, enter this code on the portal:</p>
<p style="margin:0 0 16px;font-size:30px;font-weight:bold;letter-spacing:6px;font-family:'Courier New',monospace;">${escape(code)}</p>
<p style="margin:0 0 20px;"><a href="${escape(link)}" style="display:inline-block;background:#c45f00;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;letter-spacing:1px;text-transform:uppercase;padding:12px 20px;border-radius:2px;">Confirm my email</a></p>
<p style="margin:0;font-size:13px;line-height:1.5;color:#626262;">The code and the link work once and expire in an hour. If you didn't join the Batch 91 Portal, you can ignore this email.</p>
</div>
</body></html>`;
  return { subject, text, html };
}
