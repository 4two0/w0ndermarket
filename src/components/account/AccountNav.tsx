"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/account", label: "Übersicht" },
  { href: "/account/orders", label: "Bestellungen" },
  { href: "/account/settings", label: "Einstellungen" },
];

export default function AccountNav({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();

  return (
    <nav className="acc-nav" aria-label="Kontonavigation">
      {LINKS.map((l) => {
        const active = l.href === "/account" ? pathname === "/account" : pathname.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className="acc-nav-link" aria-current={active ? "page" : undefined}>
            {l.label}
          </Link>
        );
      })}
      <Link href="/" className="acc-nav-link">
        Zurück zum Shop
      </Link>
      {isAdmin && (
        <Link href="/admin" className="acc-nav-link acc-nav-admin">
          Admin
        </Link>
      )}
    </nav>
  );
}
