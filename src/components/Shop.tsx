"use client";

import { useEffect, useMemo, useState } from "react";
import { PRODUCTS, formatEUR, type Product } from "@/lib/products";

type Cart = Record<string, number>; // productId -> qty
const STORAGE_KEY = "wm-cart";

function initials(t: string): string {
  return t
    .replace(/[^A-Za-z0-9 ]/g, "")
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase();
}

export default function Shop() {
  const [cart, setCart] = useState<Cart>({});
  const [activeCat, setActiveCat] = useState<string>("Alle");
  const [detail, setDetail] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cart aus localStorage laden/speichern (nur Komfort pro Browser).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setCart(JSON.parse(raw));
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch {}
  }, [cart]);

  const cats = useMemo(
    () => ["Alle", ...Array.from(new Set(PRODUCTS.map((p) => p.cat)))],
    []
  );
  const list = useMemo(
    () => PRODUCTS.filter((p) => activeCat === "Alle" || p.cat === activeCat),
    [activeCat]
  );
  const items = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, qty]) => ({ p: PRODUCTS.find((x) => x.id === id)!, qty }))
        .filter((x) => x.p),
    [cart]
  );
  const totalCents = items.reduce((s, { p, qty }) => s + p.priceCents * qty, 0);
  const totalQty = Object.values(cart).reduce((a, b) => a + b, 0);

  function add(id: string) {
    setCart((c) => ({ ...c, [id]: (c[id] || 0) + 1 }));
  }
  function remove(id: string) {
    setCart((c) => {
      const next = { ...c };
      delete next[id];
      return next;
    });
  }

  async function checkout() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: Object.entries(cart).map(([id, qty]) => ({ id, qty })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Checkout fehlgeschlagen.");
      }
      window.location.href = data.url; // Weiterleitung zu Stripe
    } catch (e: any) {
      setError(e.message || "Checkout fehlgeschlagen.");
      setLoading(false);
    }
  }

  return (
    <>
      <header className="top">
        <div className="wrap inner">
          <a className="brand" href="/">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="w0nder.Market" />
          </a>
          <div className="spacer" />
          <button
            className="iconbtn cart-btn"
            onClick={() => setCartOpen(true)}
            aria-label="Warenkorb öffnen"
          >
            🛒 Warenkorb
            {totalQty > 0 && <span className="cart-count">{totalQty}</span>}
          </button>
        </div>
      </header>

      <section className="hero">
        <div className="wrap inner">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo" src="/logo.png" alt="w0nder Market Logo" />
          <p>
            Premium-Accounts und Mod-Menüs – geprüft, sofort verfügbar, mit
            automatischer Lieferung direkt nach der Zahlung.
          </p>
          <a className="cta" href="#katalog">
            Katalog ansehen →
          </a>
          <div className="stats">
            <div className="stat">
              <b className="chrome">{PRODUCTS.length}</b>
              <span>Angebote im Katalog</span>
            </div>
            <div className="stat">
              <b className="chrome">&lt; 5 Min</b>
              <span>Ø Lieferzeit</span>
            </div>
            <div className="stat">
              <b className="chrome">24/7</b>
              <span>Support</span>
            </div>
          </div>
        </div>
      </section>

      <main id="katalog">
        <div className="wrap inner">
          <div className="section-head">
            <h2 className="chrome">Katalog</h2>
            <span style={{ color: "var(--muted)", fontSize: ".9rem" }}>
              {list.length} Angebot{list.length === 1 ? "" : "e"}
            </span>
          </div>

          <div className="filters">
            {cats.map((c) => (
              <button
                key={c}
                className="chip"
                aria-pressed={c === activeCat}
                onClick={() => setActiveCat(c)}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="grid">
            {list.map((p) => {
              const low = p.badge === "Selten" || p.badge === "Premium";
              return (
                <article
                  key={p.id}
                  className="card"
                  onClick={() => setDetail(p)}
                >
                  <div
                    className="thumb"
                    style={{
                      background: `linear-gradient(135deg, ${p.color}, ${p.color}aa)`,
                    }}
                  >
                    {p.badge && <span className="tag">{p.badge}</span>}
                    <span className="glyph">{initials(p.title)}</span>
                  </div>
                  <div className="card-body">
                    <h3>{p.title}</h3>
                    <div className="sub">
                      {p.cat} · {p.sub}
                    </div>
                    <div className="card-foot">
                      <span className="price chrome">
                        {formatEUR(p.priceCents)}
                      </span>
                      <span className={`avail ${low ? "low" : ""}`}>
                        {low ? "begrenzt" : "verfügbar"}
                      </span>
                    </div>
                    <button
                      className="add"
                      onClick={(e) => {
                        e.stopPropagation();
                        add(p.id);
                      }}
                    >
                      In den Warenkorb
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </main>

      <footer>
        <div className="wrap inner">
          <span>w0nder.Market</span>
          <span>© {new Date().getFullYear()} w0nder.eu</span>
        </div>
      </footer>

      {/* Produktdetail */}
      {detail && (
        <>
          <div className="scrim" onClick={() => setDetail(null)} />
          <aside className="panel detail" aria-label="Produktdetails">
            <div className="panel-head">
              <h2 className="chrome">Details</h2>
              <button className="x" onClick={() => setDetail(null)}>
                ✕
              </button>
            </div>
            <div className="panel-body">
              <div
                className="big"
                style={{
                  background: `linear-gradient(135deg, ${detail.color}, ${detail.color}aa)`,
                }}
              >
                {initials(detail.title)}
              </div>
              <h2>{detail.title}</h2>
              <div className="dsub">
                {detail.cat} · {detail.sub}
              </div>
              <div className="dprice chrome">{formatEUR(detail.priceCents)}</div>
              <strong>Enthalten:</strong>
              <ul>
                {detail.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </div>
            <div className="panel-foot">
              <button
                className="btn-primary"
                onClick={() => {
                  add(detail.id);
                  setDetail(null);
                  setCartOpen(true);
                }}
              >
                In den Warenkorb
              </button>
            </div>
          </aside>
        </>
      )}

      {/* Warenkorb */}
      {cartOpen && (
        <>
          <div className="scrim" onClick={() => setCartOpen(false)} />
          <aside className="panel" aria-label="Warenkorb">
            <div className="panel-head">
              <h2 className="chrome">Warenkorb</h2>
              <button className="x" onClick={() => setCartOpen(false)}>
                ✕
              </button>
            </div>
            <div className="panel-body">
              {items.length === 0 ? (
                <div className="empty">
                  Dein Warenkorb ist leer.
                  <br />
                  Füge oben ein Angebot hinzu.
                </div>
              ) : (
                items.map(({ p, qty }) => (
                  <div className="cart-line" key={p.id}>
                    <div
                      className="mini"
                      style={{
                        background: `linear-gradient(135deg, ${p.color}, ${p.color}aa)`,
                      }}
                    >
                      {initials(p.title)}
                    </div>
                    <div className="info">
                      <h4>{p.title}</h4>
                      <span>
                        {formatEUR(p.priceCents)} × {qty}
                      </span>
                      <br />
                      <button className="rm" onClick={() => remove(p.id)}>
                        entfernen
                      </button>
                    </div>
                    <span className="lp">{formatEUR(p.priceCents * qty)}</span>
                  </div>
                ))
              )}
            </div>
            <div className="panel-foot">
              {error && (
                <div style={{ color: "var(--warn)", fontSize: ".85rem", marginBottom: 10 }}>
                  {error}
                </div>
              )}
              <div className="total-row">
                <span className="t">Gesamt</span>
                <b>{formatEUR(totalCents)}</b>
              </div>
              <button
                className="btn-primary"
                disabled={items.length === 0 || loading}
                onClick={checkout}
              >
                {loading ? "Weiterleitung …" : "Zur Kasse (Stripe)"}
              </button>
            </div>
          </aside>
        </>
      )}
    </>
  );
}
