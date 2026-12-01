"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n/client";

const LINKS = [
  { href: "/admin", key: "dashboard", icon: "▦", exact: true },
  { href: "/admin/products", key: "products", icon: "◈", exact: false },
  { href: "/admin/keys", key: "keys", icon: "⚿", exact: false },
  { href: "/admin/orders", key: "orders", icon: "≣", exact: false },
  { href: "/admin/users", key: "users", icon: "◎", exact: false },
] as const;

export default function AdminNav() {
  const pathname = usePathname() ?? "";
  const t = useT("admin");
  return (
    <nav className="a-nav" aria-label={t("nav.aria")}>
      {LINKS.map((l) => {
        const active = l.exact ? pathname === l.href : pathname === l.href || pathname.startsWith(`${l.href}/`);
        return (
          <Link key={l.href} href={l.href} className={`a-nav-link${active ? " active" : ""}`} aria-current={active ? "page" : undefined}>
            <span className="a-nav-icon" aria-hidden="true">{l.icon}</span>
            {t(`nav.${l.key}`)}
          </Link>
        );
      })}
      <Link href="/" className="a-nav-link a-nav-shop">
        <span className="a-nav-icon" aria-hidden="true">↗</span>
        {t("nav.toShop")}
      </Link>
    </nav>
  );
}
