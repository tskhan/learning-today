import "server-only";
import { cookies } from "next/headers";
import { readSignedTime, signTime } from "@/lib/signed-time";
import { RECOVERY_COOKIE, RECOVERY_LIMIT_MS, recoveryKey, SEEN_COOKIE, timeKey } from "@/lib/session-idle";

const SEEN_COOKIE_OPTIONS = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 };

async function seenValue(): Promise<string> {
  return signTime(Date.now(), timeKey("seen"));
}

/** Starts the 30-minute idle clock afresh (on every sign-in, so yesterday's cookie can't sign anyone out). */
export async function markActive(): Promise<void> {
  (await cookies()).set(SEEN_COOKIE, await seenValue(), SEEN_COOKIE_OPTIONS);
}

export async function forgetActivity(): Promise<void> {
  (await cookies()).delete(SEEN_COOKIE);
}

/** Called when a password-reset link is opened: the new password may be chosen for 15 minutes. */
export async function startRecovery(userId: string): Promise<void> {
  (await cookies()).set(RECOVERY_COOKIE, await signTime(Date.now(), recoveryKey(userId)), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: RECOVERY_LIMIT_MS / 1000,
  });
}

/** Whether this browser opened a reset link for this member in the last 15 minutes. */
export async function inRecovery(userId: string, now = Date.now()): Promise<boolean> {
  const at = await readSignedTime((await cookies()).get(RECOVERY_COOKIE)?.value, recoveryKey(userId));
  return at !== null && now - at <= RECOVERY_LIMIT_MS && at <= now;
}

export async function endRecovery(): Promise<void> {
  (await cookies()).delete(RECOVERY_COOKIE);
}
