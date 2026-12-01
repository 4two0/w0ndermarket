"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n/client";

const LINKS = [
  { href: "/account", key: "overview" },
  { href: "/account/orders", key: "orders" },
  { href: "/account/settings", key: "settings" },
] as const;

export default function AccountNav({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const t = useT();

  return (
    <nav className="acc-nav" aria-label={t("account.nav.aria")}>
      {LINKS.map((l) => {
        const active = l.href === "/account" ? pathname === "/account" : pathname.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className="acc-nav-link" aria-current={active ? "page" : undefined}>
            {t(`account.nav.${l.key}`)}
          </Link>
        );
      })}
      <Link href="/" className="acc-nav-link">
        {t("common.backToShop")}
      </Link>
      {isAdmin && (
        <Link href="/admin" className="acc-nav-link acc-nav-admin">
          {t("common.admin")}
        </Link>
      )}
    </nav>
  );
}
