"use client";
import { useEffect } from "react";
import { Header } from "@/app/components/Header";

interface ErrorPageProps {
  error: unknown;
  retry: () => void;
}

/** Shown when a page fails to load, for example while the database can't be reached. */
export default function ErrorPage({ error, retry }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const code = error instanceof Error && "digest" in error ? String(error.digest) : null;
  return (
    <>
      <Header />
      <main id="main" className="wrap stack">
        <h1>Something went wrong</h1>
        <p className="muted">The portal couldn&apos;t load this page. Try again in a minute; if it keeps happening, tell an admin in the WhatsApp group.</p>
        {code ? <p className="small muted">Error code: {code}</p> : null}
        <p><button type="button" className="btn" onClick={() => retry()}>Try again</button></p>
      </main>
    </>
  );
}
