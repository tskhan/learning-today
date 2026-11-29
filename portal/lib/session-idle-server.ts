import "server-only";
import { cookies } from "next/headers";
import { signTime } from "@/lib/signed-time";
import { SEEN_COOKIE, timeKey } from "@/lib/session-idle";

export const SEEN_COOKIE_OPTIONS = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 };

export async function seenValue(): Promise<string> {
  return signTime(Date.now(), timeKey("seen"));
}

/** Starts the 30-minute idle clock afresh (on every sign-in, so yesterday's cookie can't sign anyone out). */
export async function markActive(): Promise<void> {
  (await cookies()).set(SEEN_COOKIE, await seenValue(), SEEN_COOKIE_OPTIONS);
}

export async function forgetActivity(): Promise<void> {
  (await cookies()).delete(SEEN_COOKIE);
}
