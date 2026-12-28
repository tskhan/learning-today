import { buildContactEmail, readContact } from "@/lib/contact";
import { claimContactSlot, releaseContactSlot } from "@/lib/contact-throttle";
import { sendBatch } from "@/lib/resend";
import { ipFromHeaders } from "@/lib/signup-throttle";
import { createAdminClient } from "@/lib/supabase/admin";

/** The only site whose contact form may post here. */
const SITE = "https://learning-today.com";
/** Far above the longest allowed message, even in four-byte characters. */
const MAX_BYTES = 64 * 1024;

const FAILED = "Your message couldn't be sent just now. Please try again in a few minutes.";

/** Every answer, errors included, carries the header that lets the page on learning-today.com read it. */
const answer = (status: number, body: { ok: true } | { error: string; field?: string }) =>
  Response.json(body, { status, headers: { "Access-Control-Allow-Origin": SITE, "Cache-Control": "no-store" } });

/**
 * The contact form on learning-today.com/contact.html. Emails the message to CONTACT_TO; nothing
 * but the sender's network address is stored, for 24 hours, to limit floods.
 */
export async function POST(request: Request) {
  if (request.headers.get("origin") !== SITE) return answer(403, { error: "Please use the form on learning-today.com." });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return answer(413, { error: "That message is too long." });

  let fd: FormData;
  try {
    fd = await request.formData();
  } catch {
    return answer(400, { error: FAILED });
  }
  const read = readContact(fd);
  if (!read.ok) return answer(400, { error: read.error, field: read.field });

  const to = process.env.CONTACT_TO;
  const key = process.env.RESEND_API_KEY;
  if (!to || !key) {
    console.error("contact: CONTACT_TO or RESEND_API_KEY is not set (see portal/SETUP.md)");
    return answer(500, { error: FAILED });
  }

  const admin = createAdminClient();
  let slot: number | null = null;
  try {
    slot = await claimContactSlot(admin, ipFromHeaders(request.headers));
    if (slot === null) return answer(429, { error: "Too many messages have been sent for now. Please try again later." });
    await sendBatch(key, [buildContactEmail(read.message, to)]);
  } catch (e) {
    console.error("contact: could not send a message", e);
    if (slot !== null) await releaseContactSlot(admin, slot);
    return answer(500, { error: FAILED });
  }
  return answer(200, { ok: true });
}
