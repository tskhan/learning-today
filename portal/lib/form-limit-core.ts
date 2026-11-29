import { readSignedTime } from "@/lib/signed-time";

/** How long a sign-in form stays usable after the page (or the form's last answer) was sent. */
export const FORM_LIMIT_MS = 10 * 60_000;

export const FORM_EXPIRED_MESSAGE = "This page timed out after 10 minutes. Please try again.";

/** True when a form's timestamp is missing, edited or older than the limit. */
export async function formTokenExpired(token: string | null | undefined, key: string, now = Date.now()): Promise<boolean> {
  const issued = await readSignedTime(token, key);
  return issued === null || now - issued > FORM_LIMIT_MS || issued - now > 60_000;
}
