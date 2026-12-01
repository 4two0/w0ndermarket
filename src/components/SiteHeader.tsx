"use client";

import Link from "next/link";

// Kopfzeile des Shops: Logo links, rechts Warenkorb + Konto-Links.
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
}

export default function SiteHeader({ user, cartCount = 0, onCartClick }: SiteHeaderProps) {
  const cartInner = (
    <>
      <span aria-hidden="true">🛒</span>
      <span className="cart-label">Warenkorb</span>
      {cartCount > 0 && <span className="cart-count">{cartCount}</span>}
    </>
  );

  return (
    <header className="top">
      <div className="wrap inner">
        <Link className="brand" href="/" aria-label="w0nder.Market – Startseite">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="w0nder.Market" />
        </Link>
        <div className="spacer" />
        <nav className="site-nav" aria-label="Hauptnavigation">
          {onCartClick ? (
            <button className="iconbtn cart-btn" onClick={onCartClick} aria-label="Warenkorb öffnen">
              {cartInner}
            </button>
          ) : (
            <Link className="iconbtn cart-btn" href="/#katalog" aria-label="Zum Shop">
              {cartInner}
            </Link>
          )}
          {user ? (
            <>
              {user.role === "ADMIN" && (
                <Link className="navlink admin" href="/admin">
                  Admin
                </Link>
              )}
              <Link className="navlink primary" href="/account">
                Mein Konto
              </Link>
            </>
          ) : (
            <>
              <Link className="navlink" href="/login">
                Login
              </Link>
              <Link className="navlink primary" href="/register">
                Registrieren
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
