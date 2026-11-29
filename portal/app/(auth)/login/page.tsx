import type { Metadata } from "next";
import { issueFormToken } from "@/lib/form-limit";
import Link from "next/link";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; removed?: string; timeout?: string }> }) {
  const { next, removed, timeout } = await searchParams;
  return (
    <div className="stack">
      <div>
        <h1>Log in</h1>
        <p className="muted">Welcome back. Log in with the email you joined with.</p>
      </div>
      {removed ? (
        <p className="error" role="alert">This account has been removed. Contact the batch admin if you think this is a mistake.</p>
      ) : null}
      {timeout ? (
        <p className="error" role="alert">You were signed out after 30 minutes without activity. Log in again to carry on.</p>
      ) : null}
      <LoginForm next={next ?? "/"} formToken={await issueFormToken()} />
      <p className="small">
        <Link href="/forgot-password">Forgot password?</Link>
      </p>
      <p className="small">
        New here? <Link href="/signup">Join the batch</Link>
      </p>
    </div>
  );
}
