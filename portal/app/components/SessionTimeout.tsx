"use client";
import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { logOut, signOutAfterIdle } from "@/app/(auth)/actions";
import { IDLE_LIMIT_MS } from "@/lib/session-idle";
import { useModal } from "./Modal";

const WARN_AT = IDLE_LIMIT_MS - 60_000; // a minute before signing out
const PING_EVERY = 5 * 60_000;
const CHECK_EVERY = 15_000;

/**
 * Signs a member out after 30 minutes without typing, clicking or scrolling, with a warning a
 * minute before. While they're active it tells the server every few minutes (/api/session/ping),
 * so the server's own 30-minute check (proxy.ts) never cuts off someone writing a long reply.
 */
export function SessionTimeout() {
  const pathname = usePathname();
  const lastActive = useRef(0);
  const lastPing = useRef(0);
  const leaving = useRef(false);
  const [warning, setWarning] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const ping = () => {
    lastPing.current = Date.now();
    void fetch("/api/session/ping", { cache: "no-store" }).catch(() => {});
  };
  const stay = () => {
    lastActive.current = Date.now();
    setWarning(false);
    ping();
  };
  // The dialog also closes on Esc, the back gesture or a click outside, which counts as staying.
  // But it fires "close" too when it shuts because the warning has already gone (after "Stay
  // signed in"), a moment later; that must not count as activity again, at that later time.
  useModal(dialog, warning, () => {
    if (warning) stay();
  });

  useEffect(() => {
    lastActive.current = Date.now();
    lastPing.current = Date.now();
    const active = () => {
      lastActive.current = Date.now();
      if (Date.now() - lastPing.current >= PING_EVERY) ping();
    };
    const events = ["keydown", "pointerdown", "wheel", "touchstart", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, active, { passive: true, capture: true }));
    const timer = setInterval(() => {
      const idle = Date.now() - lastActive.current;
      if (idle >= IDLE_LIMIT_MS && !leaving.current) {
        leaving.current = true;
        void signOutAfterIdle(window.location.pathname + window.location.search);
      } else if (idle >= WARN_AT) {
        setWarning(true);
      }
    }, CHECK_EVERY);
    return () => {
      events.forEach((e) => window.removeEventListener(e, active, { capture: true }));
      clearInterval(timer);
    };
  }, [pathname]);

  return (
    <dialog ref={dialog} className="modal" aria-labelledby={titleId}>
      {warning ? (
        <>
          <h1 id={titleId}>You&apos;ll be signed out soon</h1>
          <p>You haven&apos;t done anything for 29 minutes, so the portal will sign you out in 1 minute to keep your account safe.</p>
          <div className="modal-actions">
            <button type="button" className="btn-quiet" onClick={() => void logOut()}>Sign out</button>
            <button type="button" className="btn" onClick={stay} autoFocus>Stay signed in</button>
          </div>
        </>
      ) : null}
    </dialog>
  );
}
