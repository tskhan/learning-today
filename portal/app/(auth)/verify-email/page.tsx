import type { Metadata } from "next";
import { issueFormToken } from "@/lib/form-limit";
import Link from "next/link";
import { ResendForm, VerifyForm } from "./VerifyForms";

export const metadata: Metadata = { title: "Confirm your email" };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ email?: string; from?: string; unsent?: string; expired?: string }> }) {
  const { email = "", from, unsent, expired } = await searchParams;
  const formToken = await issueFormToken();
  return (
    <div className="stack">
      <div>
        <h1>Check your email</h1>
        {from === "login" ? (
          <p className="error" role="alert">Confirm your email first. We&apos;ve sent you a new code.</p>
        ) : null}
        {expired ? (
          <p className="error" role="alert">That link has expired or was already used. Enter the code from the latest email, or send a new one.</p>
        ) : null}
        {unsent ? (
          <p className="error" role="alert">We couldn&apos;t send the confirmation email just now. Use &quot;Send a new code&quot; below in a few minutes.</p>
        ) : null}
        <p className="muted">
          We sent a code{email ? <> to <b>{email}</b></> : null}. Enter it below, or open the link in the email. It expires in an hour; check your spam folder if you can&apos;t see it.
        </p>
      </div>
      <VerifyForm email={email} formToken={formToken} />
      <ResendForm email={email} formToken={formToken} />
      <p className="small">
        <Link href="/login">Back to log in</Link>
      </p>
    </div>
  );
}
