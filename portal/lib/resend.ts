import "server-only";

/** Resend's batch endpoint: up to 100 emails per call. Overridable for tests (a stand-in server). */
const RESEND_URL = process.env.RESEND_API_URL ?? "https://api.resend.com/emails/batch";
export const FROM = process.env.NOTIFY_FROM ?? "Batch 91 Portal <no-reply@learning-today.com>";
export const PER_CALL = 100;
/** Resend allows 2 calls a second; waiting this long between batches keeps under it. */
export const BETWEEN_CALLS_MS = 600;
/** A call that hasn't answered by then is given up, so a slow Resend can't hang a request or the cron job. */
const TIMEOUT_MS = 15_000;

export { siteUrl } from "@/lib/site-url";

export const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export { batchKey } from "@/lib/batch-key";


/**
 * Sends one batch (at most PER_CALL emails). Throws on a refusal or a timeout. The idempotency key
 * makes Resend ignore a repeat of the same batch within 24 hours, so a retry never double-sends.
 */
export async function sendBatch(key: string, emails: unknown[], idempotencyKey?: string): Promise<void> {
  const res = await fetch(RESEND_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey.slice(0, 256) } : {}),
    },
    body: JSON.stringify(emails),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
}
