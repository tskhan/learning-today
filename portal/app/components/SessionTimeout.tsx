"use client";
import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { logOut, signOutAfterIdle } from "@/app/(auth)/actions";
import { IDLE_LIMIT_MS } from "@/lib/session-idle";
import { clearDrafts } from "@/lib/drafts";
import { useModal } from "./Modal";

const WARN_AT = IDLE_LIMIT_MS - 60_000; // a minute before signing out
const PING_EVERY = 5 * 60_000;
const CHECK_EVERY = 15_000;
const SHARE_EVERY = 5_000;

/** When any of the portal's tabs was last used: they share one sign-in, so an idle tab mustn't end it. */
const SHARED_KEY = "lt-active";
const readShared = () => { try { return Number(localStorage.getItem(SHARED_KEY)) || 0; } catch { return 0; } };
const share = (time: number) => {
  if (Math.abs(time - readShared()) < SHARE_EVERY) return;
  try { localStorage.setItem(SHARED_KEY, String(time)); } catch {}
};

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
  const markUsed = () => {
    lastActive.current = Date.now();
    share(lastActive.current);
  };
  const stay = () => {
    markUsed();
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
    markUsed();
    lastPing.current = Date.now();
    const active = () => {
      // Opening the warning scrolls and focuses; only "Stay signed in" (or closing it) counts then.
      if (dialog.current?.open) return;
      markUsed();
      if (Date.now() - lastPing.current >= PING_EVERY) ping();
    };
    const events = ["keydown", "pointerdown", "wheel", "touchstart", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, active, { passive: true, capture: true }));
    const timer = setInterval(() => {
      const idle = Date.now() - Math.max(lastActive.current, readShared());
      if (idle >= IDLE_LIMIT_MS && !leaving.current) {
        leaving.current = true;
        clearDrafts();
        void signOutAfterIdle(window.location.pathname + window.location.search);
      } else {
        setWarning(idle >= WARN_AT);
      }
    }, CHECK_EVERY);
    return () => {
      events.forEach((e) => window.removeEventListener(e, active, { capture: true }));
      clearInterval(timer);
    };
  }, [pathname]);

  return (
    <dialog ref={dialog} className="modal" aria-labelledby={titleId} {...({ closedby: "any" } as object)}>
      {warning ? (
        <>
          <h2 id={titleId}>You&apos;ll be signed out soon</h2>
          <p>You haven&apos;t done anything for 29 minutes, so the portal will sign you out in 1 minute to keep your account safe.</p>
          <div className="modal-actions">
            <button type="button" className="btn-quiet" onClick={() => { clearDrafts(); void logOut(); }}>Sign out</button>
            <button type="button" className="btn" onClick={stay} data-autofocus>Stay signed in</button>
          </div>
        </>
      ) : null}
    </dialog>
  );
}
