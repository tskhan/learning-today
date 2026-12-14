import type { Metadata } from "next";
import { issueFormToken } from "@/lib/form-limit";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { inRecovery } from "@/lib/session-idle-server";
import { ResetForm } from "./ResetForm";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  // Being signed in isn't enough: the reset link must have been opened in this browser just now.
  const userId = data?.claims?.sub;
  const allowed = Boolean(userId) && (await inRecovery(userId as string));
  return (
    <div className="stack">
      <h1>Choose a new password</h1>
      {allowed ? (
        <ResetForm formToken={await issueFormToken()} />
      ) : (
        <p className="error" role="alert">
          Your reset link has expired. <Link href="/forgot-password">Request a new one</Link>.
        </p>
      )}
    </div>
  );
}
