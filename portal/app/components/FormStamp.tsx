"use client";
import { useEffect, useState } from "react";
import { FORM_LIMIT_MS } from "@/lib/form-limit-core";

/**
 * The hidden timestamp a sign-in form sends (the server refuses it after 10 minutes), and a note
 * once that time has passed. Give it `key={token}` so a fresh timestamp restarts the clock.
 */
export function FormStamp({ token }: { token: string }) {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setExpired(true), FORM_LIMIT_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <>
      <input type="hidden" name="form_ts" value={token} />
      {expired ? <p className="error" role="status">This page has timed out. Sending it will ask you to try again.</p> : null}
    </>
  );
}
