import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

/** A class, discussion or notification that doesn't exist, shown inside the portal's header and menu. */
export default function MemberNotFound() {
  return (
    <div className="stack">
      <h1>Page not found</h1>
      <p className="muted">The address may be wrong, or the class or discussion may have been deleted.</p>
      <p><Link className="btn" href="/">Go to the dashboard</Link></p>
    </div>
  );
}
