"use client";
import { useEffect } from "react";

/** A member page that fails to load: shown inside the portal's header and menu, so the rest still works. */
export default function MemberError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const code = error instanceof Error && "digest" in error ? String(error.digest) : null;
  return (
    <div className="stack">
      <h1>Something went wrong</h1>
      <p className="muted">The portal couldn&apos;t load this page. Try again in a minute; if it keeps happening, tell an admin in the WhatsApp group.</p>
      {code ? <p className="small muted">Error code: {code}</p> : null}
      <p><button type="button" className="btn" onClick={() => retry()}>Try again</button></p>
    </div>
  );
}
