import "server-only";
import { field, type FormState } from "@/lib/forms";
import { signTime } from "@/lib/signed-time";
import { FORM_EXPIRED_MESSAGE, formTokenExpired } from "@/lib/form-limit-core";
import { timeKey } from "@/lib/session-idle";

/** A fresh signed timestamp for a sign-in form's hidden `form_ts` field. */
export async function issueFormToken(): Promise<string> {
  return signTime(Date.now(), timeKey("form"));
}

/**
 * Runs a sign-in form's action only if the form is under 10 minutes old, and gives every answer a
 * fresh timestamp, so the 10 minutes count from the page (or the form's last answer).
 */
export async function withinFormLimit(fd: FormData, run: () => Promise<FormState>): Promise<FormState> {
  if (await formTokenExpired(field(fd, "form_ts"), timeKey("form"))) {
    return { error: FORM_EXPIRED_MESSAGE, token: await issueFormToken() };
  }
  const result = await run();
  return { ...result, token: await issueFormToken() };
}
