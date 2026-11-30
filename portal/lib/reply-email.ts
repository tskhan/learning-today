import { excerpt } from "@/lib/markdown";

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** "X replied to your discussion" or "X quoted you", with the reply's text and a link to it. */
export function buildReplyEmail({ kind, actor, threadTitle, body, link, profileLink }: {
  kind: "reply" | "quote";
  actor: string;
  threadTitle: string;
  body: string;
  link: string;
  profileLink: string;
}): { subject: string; text: string; html: string } {
  const first = actor.trim().split(/\s+/)[0] || "Someone";
  const subject = kind === "reply" ? `${first} replied to your discussion "${threadTitle}"` : `${first} quoted you in "${threadTitle}"`;
  const lead = kind === "reply" ? `${actor} replied to your discussion "${threadTitle}":` : `${actor} quoted you in "${threadTitle}":`;
  const said = excerpt(body, 400) || "📷 Picture";
  const text = [lead, "", said, "", `Read and reply: ${link}`, "", `To stop these emails, turn them off in your profile: ${profileLink}`].join("\n");
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;padding:24px 12px;background:#ededed;font-family:Arial,Helvetica,sans-serif;color:#222222;">
<div style="max-width:560px;margin:0 auto;background:#f6f6f6;border:1px solid #cfcfcf;border-radius:8px;padding:24px;">
<p style="margin:0 0 12px;font-size:15px;line-height:1.5;">${escape(lead)}</p>
<blockquote style="margin:0 0 20px;padding:10px 14px;border-left:3px solid #c45f00;background:#ffffff;font-size:15px;line-height:1.55;color:#333333;">${escape(said)}</blockquote>
<p style="margin:0;"><a href="${escape(link)}" style="display:inline-block;background:#c45f00;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;letter-spacing:1px;text-transform:uppercase;padding:12px 20px;border-radius:2px;">Read and reply</a></p>
</div>
<p style="max-width:560px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#626262;text-align:center;"><a href="${escape(profileLink)}" style="color:#626262;">Turn reply emails off in your profile</a>.</p>
</body></html>`;
  return { subject, text, html };
}
