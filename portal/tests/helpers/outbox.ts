// Reads what the portal "sent" through the Resend stand-in (tests/helpers/resend-standin.mjs).
const BASE = "http://127.0.0.1:54399";

export interface SentEmail { from: string; to: string[]; subject: string; html: string; text: string; headers?: Record<string, string> }

/** Every email recorded so far, optionally only those to `to`. */
export async function sentEmails(to?: string): Promise<SentEmail[]> {
  const all = (await (await fetch(`${BASE}/emails`)).json()) as SentEmail[];
  return to ? all.filter((m) => m.to.includes(to)) : all;
}

/** Forgets every recorded email. */
export async function clearOutbox(): Promise<void> {
  await fetch(`${BASE}/emails`, { method: "DELETE" });
}

/** Makes the stand-in answer the next send with an error. */
export async function failNextSend(): Promise<void> {
  await fetch(`${BASE}/control/fail-next`, { method: "POST" });
}
