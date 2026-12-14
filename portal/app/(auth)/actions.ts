"use server";
import { siteUrl } from "@/lib/site-url";
import { headers } from "next/headers";
import { MIN_ALLOWED_LENGTH, SHORT_PASSWORD_ERROR } from "@/lib/password";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanText, LIMITS } from "@/lib/limits";
import { field, safeNext, type FormState } from "@/lib/forms";
import { isEmail } from "@/lib/email-address";
import { codeRequestKey, ipFromHeaders, JOIN_CODE_LIMIT, recordWrongCode, resetRequestKey, tooManyWrongCodes, verifyCodeKey } from "@/lib/signup-throttle";
import { loginErrorMessage, REMOVED_MESSAGE as REMOVED, unavailableMessage } from "@/lib/errors";
import { activateConfirmedJoiner, findUserByEmail, sendConfirmationCode } from "@/lib/email-confirmation";
import { isConfirmationCode } from "@/lib/confirm-email";
import { withinFormLimit } from "@/lib/form-limit";
import { LOGIN_LIMIT, recordFailedLogin, tooManyFailedLogins } from "@/lib/login-throttle";
import { endRecovery, forgetActivity, inRecovery, markActive } from "@/lib/session-idle-server";

const verifyPage = (email: string, extra = "") => `/verify-email?email=${encodeURIComponent(email)}${extra}`;


async function signUpNow(_prev: FormState, fd: FormData): Promise<FormState> {
  const fullName = cleanText(field(fd, "full_name"), LIMITS.name);
  const email = field(fd, "email").trim().toLowerCase();
  const password = field(fd, "password");
  const confirm = field(fd, "confirm");
  const joinCode = field(fd, "join_code").trim();
  if (!fullName) return { error: `Enter your full name (up to ${LIMITS.name} characters).` };
  if (!isEmail(email)) return { error: "Enter a valid email address." };
  if (password.length < MIN_ALLOWED_LENGTH) return { error: SHORT_PASSWORD_ERROR };
  // Before the join code is checked, so a typo doesn't use up a join-code attempt.
  if (password !== confirm) return { error: "The two passwords don't match." };

  const admin = createAdminClient();
  const { data: settings, error: settingsError } = await admin.from("settings").select("join_code").single();
  if (settingsError || !settings) {
    // Is the secret key itself accepted? (A wrong key and missing grants both look like "permission denied".)
    const { error: keyError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 });
    console.error("signUp: could not read the join code from settings", { settingsError, keyError });
    const keyRejected = keyError?.status === 401 || keyError?.status === 403;
    return { error: unavailableMessage(settingsError, !keyRejected) };
  }
  const ip = ipFromHeaders(await headers());
  if (await tooManyWrongCodes(admin, ip)) {
    return { error: `Too many wrong join codes from your network. Wait ${JOIN_CODE_LIMIT.minutes} minutes, then try again.` };
  }
  if (joinCode.toLowerCase() !== settings.join_code.trim().toLowerCase()) {
    await recordWrongCode(admin, ip);
    return { error: "That join code isn't right. Ask in the Batch 91 WhatsApp group for the current code." };
  }

  // The account starts unconfirmed (and, like every new account, removed). Confirming the email
  // activates it; only accounts marked joined_with_code here can be activated that way.
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: false,
    user_metadata: { full_name: fullName },
    app_metadata: { joined_with_code: true },
  });
  if (createError) {
    if (createError.code === "email_exists" || /already/i.test(createError.message)) {
      return { error: "There's already an account with that email. Log in instead, or reset your password." };
    }
    if (createError.code === "weak_password") return { error: "Choose a stronger password." };
    console.error("signUp: createUser failed", createError);
    return { error: "We couldn't create your account. Please try again." };
  }

  const sent = await sendConfirmationCode(created.user);
  redirect(verifyPage(email, "ok" in sent ? "" : "&unsent=1"));
}

/** Checks the code from the confirmation email, then activates the account and signs in. */
async function verifyEmailNow(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = field(fd, "email").trim().toLowerCase();
  const code = field(fd, "code").replace(/\s+/g, "");
  if (!isEmail(email)) return { error: "Enter the email you joined with." };
  if (!isConfirmationCode(code)) return { error: "Enter the code from the email (only the digits)." };
  const admin = createAdminClient();
  const key = verifyCodeKey(ipFromHeaders(await headers()));
  if (await tooManyWrongCodes(admin, key)) {
    return { error: `Too many wrong codes from your network. Wait ${JOIN_CODE_LIMIT.minutes} minutes, then try again.` };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error || !data.user) {
    await recordWrongCode(admin, key);
    return { error: "That code isn't right or has expired. Check the latest email, or send a new code." };
  }
  await activateConfirmedJoiner(data.user.id);
  const { data: profile } = await createAdminClient().from("profiles").select("status").eq("id", data.user.id).maybeSingle();
  if (profile?.status !== "active") {
    await supabase.auth.signOut();
    return { error: REMOVED };
  }
  await markActive();
  redirect("/");
}

/**
 * Sends a new confirmation code (at most one a minute). Anyone can ask, so the answer is the same
 * for every email and the sending happens after it: neither the words nor the wait say who has an
 * account.
 */
async function resendConfirmationNow(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = field(fd, "email").trim().toLowerCase();
  if (!isEmail(email)) return { error: "Enter the email you joined with." };
  const admin = createAdminClient();
  const key = codeRequestKey(ipFromHeaders(await headers()));
  if (await tooManyWrongCodes(admin, key)) {
    return { error: `Too many requests for a new code from your network. Wait ${JOIN_CODE_LIMIT.minutes} minutes, then try again.` };
  }
  await recordWrongCode(admin, key);
  after(async () => {
    try {
      const user = await findUserByEmail(email);
      if (user) await sendConfirmationCode(user);
    } catch (e) {
      console.error("resendConfirmation: could not send a new code", e);
    }
  });
  return { ok: "If that email is waiting to be confirmed, a new code is on its way (at most one a minute). Check your inbox and spam folder. Already confirmed? Log in instead." };
}

async function logInNow(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = field(fd, "email").trim().toLowerCase();
  const password = field(fd, "password");
  const next = safeNext(fd.get("next"));
  if (!email || !password) return { error: "Enter your email and password." };

  const admin = createAdminClient();
  const ip = ipFromHeaders(await headers());
  if (await tooManyFailedLogins(admin, ip, email)) {
    return { error: `Too many wrong passwords. Wait ${LOGIN_LIMIT.minutes} minutes and try again, or use "Forgot password?".` };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error?.code === "invalid_credentials") await recordFailedLogin(admin, ip, email);
  // Supabase says "email not confirmed" only after the password was right.
  if (error?.code === "email_not_confirmed") {
    const user = await findUserByEmail(email);
    if (user) await sendConfirmationCode(user);
    redirect(verifyPage(email, "&from=login"));
  }
  if (error) return { error: loginErrorMessage(error) };
  const { data: profile } = await createAdminClient()
    .from("profiles")
    .select("status")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!profile || profile.status !== "active") {
    await supabase.auth.signOut();
    return { error: REMOVED };
  }
  await markActive();
  redirect(next);
}

export async function logOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  await forgetActivity();
  redirect("/login");
}

/** Signs out a member who was inactive for 30 minutes, in this browser only; after logging in again they return to `path`. */
export async function signOutAfterIdle(path: string): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  await forgetActivity();
  redirect(`/login?timeout=1&next=${encodeURIComponent(safeNext(path))}`);
}

async function requestResetNow(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = field(fd, "email").trim().toLowerCase();
  if (!isEmail(email)) return { error: "Enter a valid email address." };
  // Every request sends an email, so each one counts (lib/signup-throttle.ts).
  const admin = createAdminClient();
  const key = resetRequestKey(ipFromHeaders(await headers()));
  if (await tooManyWrongCodes(admin, key)) {
    return { error: `Too many reset requests from your network. Wait ${JOIN_CODE_LIMIT.minutes} minutes, then try again.` };
  }
  await recordWrongCode(admin, key);
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl()}/auth/confirm?next=/reset-password`,
  });
  return { ok: "If that email has an account, a reset link is on its way. Check your inbox and spam folder." };
}

async function setNewPasswordNow(_prev: FormState, fd: FormData): Promise<FormState> {
  const password = field(fd, "password");
  const confirm = field(fd, "confirm");
  if (password.length < MIN_ALLOWED_LENGTH) return { error: SHORT_PASSWORD_ERROR };
  if (password !== confirm) return { error: "The two passwords don't match." };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId || !(await inRecovery(userId))) return { error: "Your reset link has expired. Request a new one from the login page." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") return { error: "Choose a password different from your old one." };
    if (error.code === "reauthentication_needed") {
      return { error: "For your safety, a password can only be changed soon after logging in. Use \"Forgot password?\" on the login page to get a reset link." };
    }
    return { error: "We couldn't save your new password. Please try again." };
  }
  await endRecovery();
  await markActive();
  redirect("/?reset=1");
}

// Every sign-in form expires 10 minutes after its page (or its last answer) was sent (lib/form-limit.ts).
export async function signUp(prev: FormState, fd: FormData): Promise<FormState> {
  return withinFormLimit(fd, () => signUpNow(prev, fd));
}
export async function verifyEmail(prev: FormState, fd: FormData): Promise<FormState> {
  return withinFormLimit(fd, () => verifyEmailNow(prev, fd));
}
export async function resendConfirmation(prev: FormState, fd: FormData): Promise<FormState> {
  return withinFormLimit(fd, () => resendConfirmationNow(prev, fd));
}
export async function logIn(prev: FormState, fd: FormData): Promise<FormState> {
  return withinFormLimit(fd, () => logInNow(prev, fd));
}
export async function requestReset(prev: FormState, fd: FormData): Promise<FormState> {
  return withinFormLimit(fd, () => requestResetNow(prev, fd));
}
export async function setNewPassword(prev: FormState, fd: FormData): Promise<FormState> {
  return withinFormLimit(fd, () => setNewPasswordNow(prev, fd));
}
