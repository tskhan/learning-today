import type { Metadata } from "next";
import Link from "next/link";
import { memberForToken } from "@/lib/unsubscribe-server";
import { SubmitButton } from "@/app/components/SubmitButton";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

/**
 * Where a reminder email's "Unsubscribe" link lands. It asks first (a button, not the link itself,
 * stops the emails), so email scanners that open links don't unsubscribe anyone. No sign-in needed.
 */
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ t?: string; done?: string; bad?: string }> }) {
  const { t = "", done, bad } = await searchParams;
  const member = bad ? null : await memberForToken(t);
  if (!member) {
    return (
      <div className="stack">
        <h1>Link not recognised</h1>
        <p className="muted">This unsubscribe link isn&apos;t complete. Copy the whole link from the email, or log in and turn reminder emails off in your profile.</p>
        <p className="small"><Link href="/profile#emails">Go to your profile</Link></p>
      </div>
    );
  }
  if (done || !member.subscribed) {
    return (
      <div className="stack">
        <h1>You&apos;re unsubscribed</h1>
        <p className="muted">
          {member.name}, you won&apos;t get progress reminder emails any more. Class guide and reply emails are separate; you can change them, or turn reminders back on, in your profile.
        </p>
        <p className="small"><Link href="/profile#emails">Go to your profile</Link></p>
      </div>
    );
  }
  return (
    <div className="stack">
      <h1>Stop reminder emails?</h1>
      <p className="muted">
        {member.name}, we email you twice a week, when you haven&apos;t signed in for a few days, with the classes and homework you have left.
      </p>
      <form method="post" action={`/api/unsubscribe?t=${encodeURIComponent(t)}`}>
        <SubmitButton pendingText="Unsubscribing…">Unsubscribe from reminders</SubmitButton>
      </form>
    </div>
  );
}
