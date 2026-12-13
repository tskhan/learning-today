import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/app/components/Header";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="main" className="wrap stack">
        <h1>Page not found</h1>
        <p className="muted">The address may be wrong, or the class or discussion may have been deleted.</p>
        <p><Link className="btn" href="/">Go to the dashboard</Link></p>
      </main>
    </>
  );
}
