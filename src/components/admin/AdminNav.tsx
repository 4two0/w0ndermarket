"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin", label: "Dashboard", icon: "▦", exact: true },
  { href: "/admin/products", label: "Produkte", icon: "◈" },
  { href: "/admin/keys", label: "Lagerbestand", icon: "⚿" },
  { href: "/admin/orders", label: "Bestellungen", icon: "≣" },
  { href: "/admin/users", label: "Benutzer", icon: "◎" },
];

export default function AdminNav() {
  const pathname = usePathname() ?? "";
  return (
    <nav className="a-nav" aria-label="Admin-Navigation">
      {LINKS.map((l) => {
        const active = l.exact ? pathname === l.href : pathname === l.href || pathname.startsWith(`${l.href}/`);
        return (
          <Link key={l.href} href={l.href} className={`a-nav-link${active ? " active" : ""}`} aria-current={active ? "page" : undefined}>
            <span className="a-nav-icon" aria-hidden="true">{l.icon}</span>
            {l.label}
          </Link>
        );
      })}
      <Link href="/" className="a-nav-link a-nav-shop">
        <span className="a-nav-icon" aria-hidden="true">↗</span>
        Zum Shop
      </Link>
    </nav>
  );
}
