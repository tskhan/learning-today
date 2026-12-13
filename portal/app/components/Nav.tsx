"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { logOut } from "@/app/(auth)/actions";
import { clearDrafts } from "@/lib/drafts";
import { SubmitButton } from "./SubmitButton";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/classes", label: "Classes" },
  { href: "/discussions", label: "Discussions" },
];

function isCurrent(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function Nav({ firstName, isAdmin, unreadNotices = 0 }: { firstName: string; isAdmin: boolean; unreadNotices?: number }) {
  const pathname = usePathname();
  // The layout isn't redrawn when moving between pages, so re-check the count on each page.
  const [notices, setNotices] = useState(unreadNotices);
  // A fresh count from the server (after "Mark all as read", say) replaces the one shown.
  const [counted, setCounted] = useState(unreadNotices);
  if (counted !== unreadNotices) {
    setCounted(unreadNotices);
    setNotices(unreadNotices);
  }
  const firstPath = useRef(pathname);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    // The server already counted for the first page; close the user menu after moving to another.
    if (menu.current) menu.current.open = false;
    if (pathname === firstPath.current) return;
    firstPath.current = "";
    let live = true;
    fetch("/api/notifications/count", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { count: number } | null) => { if (live && d) setNotices(d.count); })
      .catch(() => {});
    return () => { live = false; };
  }, [pathname]);
  // Escape or a click outside closes the user menu, like other menus.
  useEffect(() => {
    const close = (e: Event) => {
      const el = menu.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") return;
        el.open = false;
        el.querySelector("summary")?.focus();
      } else if (!el.contains(e.target as Node)) {
        el.open = false;
      }
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", close);
    };
  }, []);
  const links = isAdmin ? [...LINKS, { href: "/admin", label: "Admin" }] : LINKS;
  return (
    <div className="nav-bar">
      <nav aria-label="Portal" className="nav-links">
        {links.map((l) => (
          <Link key={l.href} href={l.href} aria-current={isCurrent(pathname, l.href) ? "page" : undefined}>
            {l.label}
          </Link>
        ))}
        <Link
          href="/notifications"
          aria-current={isCurrent(pathname, "/notifications") ? "page" : undefined}
          aria-label={notices ? `Notifications, ${notices} new` : "Notifications"}
        >
          <svg className="nav-bell" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
            <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
          </svg>
          <span className="nav-word">Notifications</span>
          {notices ? <span className="nav-count">{notices > 99 ? "99+" : notices}</span> : null}
        </Link>
      </nav>
      <details className="user-menu" ref={menu}>
        <summary>{firstName}</summary>
        <div className="user-menu-panel">
          <Link href="/profile">Profile</Link>
          <form action={logOut} onSubmit={() => clearDrafts()}>
            <SubmitButton className="link-button" pendingText="Logging out…">Log out</SubmitButton>
          </form>
        </div>
      </details>
    </div>
  );
}
