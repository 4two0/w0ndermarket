"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import type { Permission } from "@/lib/permissions";

// Navigationseinträge. `perm: null` = immer sichtbar (Dashboard). Sonst nur, wenn der
// angemeldete Nutzer das jeweilige Recht hat (Admins haben alle Rechte). Die Labels
// kommen aus "admin" (Bestand) bzw. "adminx" (neue Bereiche) – ns gibt den Namespace an.
type NavLink = {
  href: string;
  key: string;
  icon: string;
  exact: boolean;
  perm: Permission | null;
  ns: "admin" | "adminx";
  /** Nur für echte Admins sichtbar (Rollen-/Rechtevergabe). */
  adminOnly?: boolean;
};

const LINKS: readonly NavLink[] = [
  { href: "/admin", key: "dashboard", icon: "▦", exact: true, perm: null, ns: "admin" },
  { href: "/admin/products", key: "products", icon: "◈", exact: false, perm: "products", ns: "admin" },
  { href: "/admin/keys", key: "keys", icon: "⚿", exact: false, perm: "keys", ns: "admin" },
  { href: "/admin/orders", key: "orders", icon: "≣", exact: false, perm: "orders", ns: "admin" },
  { href: "/admin/users", key: "users", icon: "◎", exact: false, perm: "users", ns: "admin" },
  { href: "/admin/coupons", key: "coupons", icon: "％", exact: false, perm: "coupons", ns: "adminx" },
  { href: "/admin/reviews", key: "reviews", icon: "★", exact: false, perm: "reviews", ns: "adminx" },
  { href: "/admin/tickets", key: "tickets", icon: "✉", exact: false, perm: "tickets", ns: "adminx" },
  { href: "/admin/pages", key: "pages", icon: "§", exact: false, perm: "pages", ns: "adminx" },
  { href: "/admin/faq", key: "faq", icon: "?", exact: false, perm: "pages", ns: "adminx" },
  { href: "/admin/settings", key: "settings", icon: "⚙", exact: false, perm: "settings", ns: "adminx" },
  { href: "/admin/stats", key: "stats", icon: "▤", exact: false, perm: "stats", ns: "adminx" },
  { href: "/admin/staff", key: "staff", icon: "⧉", exact: false, perm: null, ns: "adminx", adminOnly: true },
];

type Props = {
  /** Rechte des angemeldeten Nutzers. Fehlt die Angabe, werden alle Einträge gezeigt (Admin). */
  permissions?: Permission[];
  /** Admins sehen immer alles. */
  isAdmin?: boolean;
};

export default function AdminNav({ permissions, isAdmin }: Props) {
  const pathname = usePathname() ?? "";
  const t = useT("admin");
  const tx = useT("adminx");
  // Rückwärtskompatibel: ohne Props (z. B. bis das Layout sie durchreicht) alles zeigen.
  const showAll = isAdmin || permissions === undefined;
  const allowed = new Set(permissions ?? []);

  const visible = LINKS.filter((l) =>
    l.adminOnly ? showAll : l.perm === null || showAll || allowed.has(l.perm),
  );

  return (
    <nav className="a-nav" aria-label={t("nav.aria")}>
      {visible.map((l) => {
        const active = l.exact ? pathname === l.href : pathname === l.href || pathname.startsWith(`${l.href}/`);
        const label = l.ns === "admin" ? t(`nav.${l.key}` as "nav.dashboard") : tx(`nav.${l.key}` as "nav.coupons");
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`a-nav-link${active ? " active" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            <span className="a-nav-icon" aria-hidden="true">{l.icon}</span>
            {label}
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
