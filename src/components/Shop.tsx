"use client";

import { useEffect, useMemo, useState } from "react";
import type { Product } from "@/lib/products";
import { formatEUR } from "@/lib/format";
import SiteHeader, { type HeaderUser } from "./SiteHeader";

type Cart = Record<string, number>; // productId -> qty
const STORAGE_KEY = "wm-cart";
const MAX_PER_PRODUCT = 10;

interface ShopProps {
  products: Product[];
  /** Freie Keys pro Produkt-ID. */
  stock: Record<string, number>;
  user: HeaderUser | null;
  customerCount: number;
}

function initials(t: string): string {
  return t
    .replace(/[^A-Za-z0-9 ]/g, "")
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase();
}

export default function Shop({ products, stock, user, customerCount }: ShopProps) {
  const [cart, setCart] = useState<Cart>({});
  const [cartLoaded, setCartLoaded] = useState(false);
  const [cartNotice, setCartNotice] = useState<string | null>(null);
  const [canceled, setCanceled] = useState(false);
  const [activeCat, setActiveCat] = useState<string>("Alle");
  const [detail, setDetail] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  function maxFor(id: string): number {
    return Math.min(MAX_PER_PRODUCT, stock[id] ?? 0);
  }

  // Warenkorb aus localStorage laden und bereinigen: unbekannte/inaktive Produkte
  // entfernen, Mengen auf den verfügbaren Bestand begrenzen.
  useEffect(() => {
    let changed = false;
    const clean: Cart = {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
          const qty = Math.floor(Number(value) || 0);
          const max = byId.has(id) ? Math.min(MAX_PER_PRODUCT, stock[id] ?? 0) : 0;
          const next = Math.min(qty, max);
          if (next !== qty) changed = true;
          if (next > 0) clean[id] = next;
        }
      }
    } catch {
      // Defekter Eintrag -> leerer Warenkorb.
    }
    setCart(clean);
    if (changed) {
      setCartNotice(
        "Dein Warenkorb wurde angepasst, weil einige Artikel nicht mehr (in dieser Menge) verfügbar sind."
      );
    }
    setCartLoaded(true);
    try {
      setCanceled(new URLSearchParams(window.location.search).get("canceled") === "1");
    } catch {}
  }, [byId, stock]);

  useEffect(() => {
    if (!cartLoaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch {}
  }, [cart, cartLoaded]);

  const cats = useMemo(
    () => ["Alle", ...Array.from(new Set(products.map((p) => p.cat)))],
    [products]
  );
  const list = useMemo(
    () => products.filter((p) => activeCat === "Alle" || p.cat === activeCat),
    [products, activeCat]
  );
  const items = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, qty]) => ({ p: byId.get(id), qty }))
        .filter((x): x is { p: Product; qty: number } => !!x.p),
    [cart, byId]
  );
  const totalCents = items.reduce((s, { p, qty }) => s + p.priceCents * qty, 0);
  const totalQty = items.reduce((s, { qty }) => s + qty, 0);

  function canAdd(id: string): boolean {
    return (cart[id] || 0) < maxFor(id);
  }
  function add(id: string) {
    setCart((c) => {
      const current = c[id] || 0;
      if (current >= maxFor(id)) return c;
      return { ...c, [id]: current + 1 };
    });
    setError(null);
  }
  function decrement(id: string) {
    setCart((c) => {
      const current = c[id] || 0;
      const next = { ...c };
      if (current <= 1) delete next[id];
      else next[id] = current - 1;
      return next;
    });
    setError(null);
  }
  function remove(id: string) {
    setCart((c) => {
      const next = { ...c };
      delete next[id];
      return next;
    });
    setError(null);
  }

  async function checkout() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map(({ p, qty }) => ({ id: p.id, qty })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Checkout fehlgeschlagen.");
      }
      window.location.href = data.url; // Weiterleitung zu Stripe
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Checkout fehlgeschlagen.");
      setLoading(false);
    }
  }

  function availability(id: string): { label: string; cls: string } {
    const n = stock[id] ?? 0;
    if (n === 0) return { label: "Ausverkauft", cls: "out" };
    if (n <= 3) return { label: `nur ${n} übrig`, cls: "low" };
    return { label: "verfügbar", cls: "" };
  }

  return (
    <>
      <SiteHeader user={user} cartCount={totalQty} onCartClick={() => setCartOpen(true)} />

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
              <b className="chrome">{customerCount.toLocaleString("de-DE")}</b>
              <span>Customer</span>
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
          {canceled && (
            <div className="notice">
              Zahlung abgebrochen – dein Warenkorb ist noch da. Du kannst jederzeit erneut zur Kasse gehen.
            </div>
          )}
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

          {list.length === 0 ? (
            <div className="empty">Aktuell sind keine Angebote verfügbar.</div>
          ) : (
            <div className="grid">
              {list.map((p) => {
                const av = availability(p.id);
                const soldOut = (stock[p.id] ?? 0) === 0;
                const addable = canAdd(p.id);
                return (
                  <article key={p.id} className="card" onClick={() => setDetail(p)}>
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
                        <span className="price chrome">{formatEUR(p.priceCents)}</span>
                        <span className={`avail ${av.cls}`}>{av.label}</span>
                      </div>
                      <button
                        className="add"
                        disabled={!addable}
                        onClick={(e) => {
                          e.stopPropagation();
                          add(p.id);
                        }}
                      >
                        {soldOut
                          ? "Ausverkauft"
                          : addable
                            ? "In den Warenkorb"
                            : "Maximale Menge im Warenkorb"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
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
              <button className="x" onClick={() => setDetail(null)} aria-label="Schließen">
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
              <p className={`avail ${availability(detail.id).cls}`} style={{ margin: "0 0 14px" }}>
                {availability(detail.id).label}
              </p>
              {detail.features.length > 0 && (
                <>
                  <strong>Enthalten:</strong>
                  <ul>
                    {detail.features.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            <div className="panel-foot">
              <button
                className="btn-primary"
                disabled={!canAdd(detail.id)}
                onClick={() => {
                  add(detail.id);
                  setDetail(null);
                  setCartOpen(true);
                }}
              >
                {(stock[detail.id] ?? 0) === 0
                  ? "Ausverkauft"
                  : canAdd(detail.id)
                    ? "In den Warenkorb"
                    : "Maximale Menge im Warenkorb"}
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
              <button className="x" onClick={() => setCartOpen(false)} aria-label="Schließen">
                ✕
              </button>
            </div>
            <div className="panel-body">
              {cartNotice && (
                <div className="notice">
                  {cartNotice}
                </div>
              )}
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
                      <span>{formatEUR(p.priceCents)} pro Stück</span>
                      <div className="qty-ctl">
                        <button onClick={() => decrement(p.id)} aria-label="Menge verringern">
                          −
                        </button>
                        <b>{qty}</b>
                        <button
                          onClick={() => add(p.id)}
                          disabled={!canAdd(p.id)}
                          aria-label="Menge erhöhen"
                        >
                          +
                        </button>
                      </div>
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
