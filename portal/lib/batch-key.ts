import { createHash } from "node:crypto";

/**
 * An idempotency key that stays the same when the same batch is sent again (a retry after a
 * timeout, when Resend may have sent it after all), and changes when the batch does: Resend
 * refuses a key it has seen with a different body. `who` is the batch's recipients.
 */
export function batchKey(prefix: string, who: string[]): string {
  return `${prefix}-${createHash("sha256").update([...who].sort().join("\n")).digest("hex").slice(0, 24)}`;
}
