/**
 * A time (ms since 1970) with an HMAC-SHA256 signature, as "<ms>.<signature>", so a hidden form
 * field or cookie can't be edited to stretch a time limit. Web Crypto, so it runs in the proxy too.
 */
const enc = new TextEncoder();

async function hmac(text: string, key: string): Promise<string> {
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
  const expected = await hmac(m[1], key);
  if (expected.length !== m[2].length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ m[2].charCodeAt(i);
  return diff === 0 ? Number(m[1]) : null;
}
