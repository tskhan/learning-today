import { sameText } from "@/lib/signed-time";

/** How old (or how far in the future) a webhook's timestamp may be, against replays. */
const TOLERANCE_S = 5 * 60;

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/**
 * Checks a webhook from Resend (signed the Svix way): the "svix-signature" header holds one or
 * more "v1,<base64 HMAC-SHA256>" of "<svix-id>.<svix-timestamp>.<raw body>", keyed with the
 * webhook's secret ("whsec_<base64 key>"). True only for a matching signature on a recent timestamp.
 */
export async function verifyResendWebhook(
  body: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature || !/^\d{1,12}$/.test(timestamp)) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > TOLERANCE_S) return false;
  let keyBytes: Uint8Array;
  try {
    keyBytes = fromBase64(secret.replace(/^whsec_/, ""));
  } catch {
    return false;
  }
  if (!keyBytes.length) return false;
  const key = await crypto.subtle.importKey("raw", keyBytes as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${body}`)));
  const expected = toBase64(mac);
  return signature
    .split(" ")
    .map((part) => part.split(","))
    .some(([version, sig]) => version === "v1" && typeof sig === "string" && sameText(sig, expected));
}

export interface EmailProblem {
  kind: "bounced" | "complained";
  addresses: string[];
  detail: string | null;
}

/** "Name <a@b.c>" or "a@b.c" → "a@b.c", lowercased. */
const address = (text: string) => (/<([^<>]+)>\s*$/.exec(text)?.[1] ?? text).trim().toLowerCase();

/**
 * What a Resend event means for the portal: a permanent bounce or a spam complaint (emails to
 * those addresses should stop), or null for anything else (a temporary bounce, a delivery...).
 */
export function emailProblemFrom(event: unknown): EmailProblem | null {
  if (!event || typeof event !== "object") return null;
  const { type, data } = event as { type?: unknown; data?: { to?: unknown; bounce?: { type?: unknown; message?: unknown; diagnosticCode?: unknown } } };
  const to = Array.isArray(data?.to) ? data.to.filter((t): t is string => typeof t === "string").map(address).filter(Boolean) : [];
  if (!to.length) return null;
  if (type === "email.complained") return { kind: "complained", addresses: to, detail: "Marked a portal email as spam" };
  if (type === "email.bounced") {
    if (data?.bounce?.type !== "Permanent") return null; // temporary bounces (a full mailbox, say) can clear up
    const diag = Array.isArray(data.bounce.diagnosticCode) ? data.bounce.diagnosticCode.find((d) => typeof d === "string") : undefined;
    const detail = [typeof data.bounce.message === "string" ? data.bounce.message : "", typeof diag === "string" ? diag : ""]
      .filter(Boolean)
      .join(" ")
      .slice(0, 500);
    return { kind: "bounced", addresses: to, detail: detail || null };
  }
  return null;
}
