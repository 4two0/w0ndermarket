"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import LanguageSwitcher from "./LanguageSwitcher";
import ThemeToggle from "./ThemeToggle";

// Kopfzeile des Shops: Logo links, rechts Warenkorb + Konto-Links + Sprachauswahl.
// Wird im Shop (mit Warenkorb-Zähler) und auf der Erfolgsseite (ohne Warenkorb-Logik) genutzt.

export interface HeaderUser {
  role: string;
}

interface SiteHeaderProps {
  user: HeaderUser | null;
  /** Anzahl Artikel im Warenkorb (nur im Shop). */
  cartCount?: number;
  /** Öffnet den Warenkorb. Fehlt die Funktion, führt der Button zurück zum Shop. */
  onCartClick?: () => void;
  /** Discord-Einladungslink (aus den Einstellungen); leer/fehlend = kein Link. */
  discordInvite?: string;
}

export default function SiteHeader({ user, cartCount = 0, onCartClick, discordInvite }: SiteHeaderProps) {
  const t = useT();
  const discord = discordInvite?.trim();
  const cartInner = (
    <>
      <span aria-hidden="true">🛒</span>
      <span className="cart-label">{t("shop.header.cart")}</span>
      {cartCount > 0 && <span className="cart-count">{cartCount}</span>}
    </>
  );

  return (
    <header className="top">
      <div className="wrap inner">
        <Link className="brand" href="/" aria-label={t("common.brand.home")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt={t("common.brand.logoAlt")} />
        </Link>
        <div className="spacer" />
        <nav className="site-nav" aria-label={t("shop.header.nav")}>
          <Link className="navlink nav-faq" href="/faq">
            {t("shop.header.faq")}
          </Link>
          {discord && (
            <a className="navlink nav-discord" href={discord} target="_blank" rel="noopener noreferrer">
              {t("shop.header.discord")}
            </a>
          )}
          {onCartClick ? (
            <button className="iconbtn cart-btn" onClick={onCartClick} aria-label={t("shop.header.openCart")}>
              {cartInner}
            </button>
          ) : (
            <Link className="iconbtn cart-btn" href="/#katalog" aria-label={t("shop.header.toShop")}>
              {cartInner}
            </Link>
          )}
          {user ? (
            <>
              <Link className="navlink nav-wishlist" href="/account/wishlist" aria-label={t("account.nav.wishlist")}>
                <span aria-hidden="true">♥</span>
              </Link>
              {(user.role === "ADMIN" || user.role === "STAFF") && (
                <Link className="navlink admin" href="/admin">
                  {t("common.admin")}
                </Link>
              )}
              <Link className="navlink primary" href="/account">
                {t("shop.header.account")}
              </Link>
            </>
          ) : (
            <>
              <Link className="navlink" href="/login">
                {t("shop.header.login")}
              </Link>
              <Link className="navlink primary" href="/register">
                {t("shop.header.register")}
              </Link>
            </>
          )}
        </nav>
        <ThemeToggle />
        <LanguageSwitcher />
      </div>
    </header>
  );
}
