/**
 * A time (ms since 1970) with an HMAC-SHA256 signature, as "<ms>.<signature>", so a hidden form
 * field or cookie can't be edited to stretch a time limit. Web Crypto, so it runs in the proxy too.
 */
const enc = new TextEncoder();

/** HMAC-SHA256 of `text`, base64url. */
export async function hmac(text: string, key: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(text)));
  return btoa(String.fromCharCode(...sig)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function signTime(ms: number, key: string): Promise<string> {
  const t = String(Math.floor(ms));
  return `${t}.${await hmac(t, key)}`;
}

/** The time in a token signed with `key`, or null if it's missing, malformed or edited. */
export async function readSignedTime(token: string | null | undefined, key: string): Promise<number | null> {
  const m = /^(\d{10,16})\.([A-Za-z0-9_-]+)$/.exec(token ?? "");
  if (!m) return null;
  return sameText(await hmac(m[1], key), m[2]) ? Number(m[1]) : null;
}

/**
 * Compares two strings in time that doesn't depend on where they differ, nor stops early when
 * their lengths differ (so a secret's length can't be found by timing).
 */
export function sameText(a: string, b: string): boolean {
  const n = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) | 0) ^ (b.charCodeAt(i) | 0);
  return diff === 0;
}
