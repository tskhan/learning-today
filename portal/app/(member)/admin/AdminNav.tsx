"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/handins", label: "Hand-ins" },
  { href: "/admin/members", label: "Members" },
  { href: "/admin/settings", label: "Settings" },
];

/** The admin section's tabs, with the current one marked for screen readers and styled. */
export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="admin-nav row">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} aria-current={pathname === l.href || pathname.startsWith(`${l.href}/`) ? "page" : undefined}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
