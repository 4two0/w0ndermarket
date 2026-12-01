"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { Product, ProductVariantView } from "@/lib/products";
import { formatEUR } from "@/lib/format";
import { CART_STORAGE_KEY, LEGACY_CART_STORAGE_KEY } from "@/lib/cart-storage";
import SiteHeader, { type HeaderUser } from "./SiteHeader";

/** Eine Warenkorb-Zeile = ein Produkt in einer Laufzeit. */
interface CartLine {
  productId: string;
  variantId: string;
  qty: number;
}
type Cart = Record<string, CartLine>; // variantId -> Zeile
const MAX_PER_LINE = 10;

interface ShopProps {
  /** Aktive Produkte inkl. aktiver Laufzeit-Varianten und deren freiem Bestand. */
  products: Product[];
  user: HeaderUser | null;
  customerCount: number;
}

interface VariantRef {
  p: Product;
  v: ProductVariantView;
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

function totalStock(p: Product): number {
  return p.variants.reduce((s, v) => s + v.stock, 0);
}

function stockLabel(n: number): { label: string; cls: string } {
  if (n === 0) return { label: "Ausverkauft", cls: "out" };
  if (n <= 3) return { label: `nur ${n} übrig`, cls: "low" };
  return { label: "verfügbar", cls: "" };
}

/** Verfügbarkeit auf Produktebene (Karte). */
function productAvailability(p: Product): { label: string; cls: string } {
  if (p.variants.length === 1) return stockLabel(p.variants[0].stock);
  return totalStock(p) === 0 ? { label: "Ausverkauft", cls: "out" } : { label: "verfügbar", cls: "" };
}

/** "ab"-Preis nur, wenn es mehrere Laufzeiten gibt. */
function priceLabel(p: Product): string {
  return p.variants.length > 1 ? `ab ${formatEUR(p.fromPriceCents)}` : formatEUR(p.fromPriceCents);
}

function firstInStock(p: Product): ProductVariantView | null {
  return p.variants.find((v) => v.stock > 0) ?? null;
}

/**
 * Liest den Warenkorb aus localStorage und bereinigt ihn: unbekannte/inaktive Varianten
 * entfernen, Mengen auf den Bestand begrenzen. Das Altformat (productId -> Menge) wird
 * übernommen, wenn das Produkt genau eine Laufzeit hat; sonst verworfen.
 */
function loadCart(
  variantIndex: Map<string, VariantRef>,
  products: Product[]
): { cart: Cart; changed: boolean } {
  const cart: Cart = {};
  let changed = false;

  function put(productId: string, variantId: string, rawQty: unknown) {
    const qty = Math.floor(Number(rawQty) || 0);
    if (qty < 1) return;
    const ref = variantIndex.get(variantId);
    if (!ref || ref.p.id !== productId) {
      changed = true;
      return;
    }
    const max = Math.min(MAX_PER_LINE, ref.v.stock);
    const current = cart[variantId]?.qty ?? 0;
    const next = Math.min(current + qty, max);
    if (next !== current + qty) changed = true;
    if (next > 0) cart[variantId] = { productId, variantId, qty: next };
    else delete cart[variantId];
  }

  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    const lines =
      parsed && typeof parsed === "object" && Array.isArray((parsed as { lines?: unknown }).lines)
        ? ((parsed as { lines: unknown[] }).lines)
        : [];
    for (const line of lines) {
      if (!line || typeof line !== "object") continue;
      const l = line as Record<string, unknown>;
      put(String(l.productId ?? ""), String(l.variantId ?? ""), l.qty);
    }
  } catch {
    // Defekter Eintrag -> ignorieren.
  }

  try {
    const legacyRaw = localStorage.getItem(LEGACY_CART_STORAGE_KEY);
    if (legacyRaw) {
      const legacy: unknown = JSON.parse(legacyRaw);
      if (legacy && typeof legacy === "object" && !Array.isArray(legacy)) {
        const byId = new Map(products.map((p) => [p.id, p]));
        for (const [productId, qty] of Object.entries(legacy as Record<string, unknown>)) {
          if (Math.floor(Number(qty) || 0) < 1) continue;
          const p = byId.get(productId);
          if (p && p.variants.length === 1) put(productId, p.variants[0].id, qty);
          else changed = true; // Laufzeit nicht eindeutig -> Artikel verwerfen.
        }
      }
      localStorage.removeItem(LEGACY_CART_STORAGE_KEY);
    }
  } catch {
    // Altformat defekt -> verwerfen.
  }

  return { cart, changed };
}

export default function Shop({ products, user, customerCount }: ShopProps) {
  const [cart, setCart] = useState<Cart>({});
  const [cartLoaded, setCartLoaded] = useState(false);
  const [cartNotice, setCartNotice] = useState<string | null>(null);
  const [canceled, setCanceled] = useState(false);
  const [activeCat, setActiveCat] = useState<string>("Alle");
  const [detail, setDetail] = useState<Product | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const optionRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const variantIndex = useMemo(() => {
    const m = new Map<string, VariantRef>();
    for (const p of products) for (const v of p.variants) m.set(v.id, { p, v });
    return m;
  }, [products]);

  function maxFor(variantId: string): number {
    return Math.min(MAX_PER_LINE, variantIndex.get(variantId)?.v.stock ?? 0);
  }

  useEffect(() => {
    const { cart: clean, changed } = loadCart(variantIndex, products);
    setCart(clean);
    if (changed) {
      setCartNotice(
        "Dein Warenkorb wurde angepasst, weil einige Artikel nicht mehr (in dieser Menge oder Laufzeit) verfügbar sind."
      );
    }
    setCartLoaded(true);
    try {
      setCanceled(new URLSearchParams(window.location.search).get("canceled") === "1");
    } catch {}
  }, [variantIndex, products]);

  useEffect(() => {
    if (!cartLoaded) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ v: 2, lines: Object.values(cart) }));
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
      Object.values(cart)
        .map((line) => {
          const ref = variantIndex.get(line.variantId);
          return ref ? { ...ref, qty: line.qty } : null;
        })
        .filter((x): x is VariantRef & { qty: number } => !!x),
    [cart, variantIndex]
  );
  const totalCents = items.reduce((s, { v, qty }) => s + v.priceCents * qty, 0);
  const totalQty = items.reduce((s, { qty }) => s + qty, 0);

  function canAdd(variantId: string): boolean {
    return (cart[variantId]?.qty || 0) < maxFor(variantId);
  }
  function add(productId: string, variantId: string) {
    setCart((c) => {
      const current = c[variantId]?.qty || 0;
      if (current >= maxFor(variantId)) return c;
      return { ...c, [variantId]: { productId, variantId, qty: current + 1 } };
    });
    setError(null);
  }
  function decrement(variantId: string) {
    setCart((c) => {
      const line = c[variantId];
      if (!line) return c;
      const next = { ...c };
      if (line.qty <= 1) delete next[variantId];
      else next[variantId] = { ...line, qty: line.qty - 1 };
      return next;
    });
    setError(null);
  }
  function remove(variantId: string) {
    setCart((c) => {
      const next = { ...c };
      delete next[variantId];
      return next;
    });
    setError(null);
  }

  function openDetail(p: Product) {
    setDetail(p);
    setSelectedVariantId((firstInStock(p) ?? p.variants[0])?.id ?? null);
  }

  async function checkout() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map(({ p, v, qty }) => ({ productId: p.id, variantId: v.id, qty })),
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

  // Tastatursteuerung der Laufzeit-Auswahl (Radiogroup): Pfeiltasten, Pos1, Ende.
  function onDurationKeyDown(e: KeyboardEvent<HTMLDivElement>, p: Product) {
    const enabled = p.variants.filter((v) => v.stock > 0);
    if (enabled.length === 0) return;
    const idx = enabled.findIndex((v) => v.id === selectedVariantId);
    let next: ProductVariantView | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = enabled[(idx + 1) % enabled.length];
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
      next = enabled[(idx - 1 + enabled.length) % enabled.length];
    else if (e.key === "Home") next = enabled[0];
    else if (e.key === "End") next = enabled[enabled.length - 1];
    if (!next) return;
    e.preventDefault();
    setSelectedVariantId(next.id);
    optionRefs.current[next.id]?.focus();
  }

  const selected: ProductVariantView | null =
    detail?.variants.find((v) => v.id === selectedVariantId) ?? null;
  const detailSoldOut = detail ? totalStock(detail) === 0 : true;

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
                const av = productAvailability(p);
                const soldOut = totalStock(p) === 0;
                const single = p.variants.length === 1 ? p.variants[0] : null;
                const addable = single ? canAdd(single.id) : !soldOut;
                return (
                  <article key={p.id} className="card" onClick={() => openDetail(p)}>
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
                      {p.variants.length > 1 && (
                        <div className="dur-hint">
                          {p.variants.map((v) => v.label).join(" · ")}
                        </div>
                      )}
                      <div className="card-foot">
                        <span className="price chrome">{priceLabel(p)}</span>
                        <span className={`avail ${av.cls}`}>{av.label}</span>
                      </div>
                      <button
                        className="add"
                        disabled={!addable}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (single) add(p.id, single.id);
                          else openDetail(p);
                        }}
                      >
                        {soldOut
                          ? "Ausverkauft"
                          : !single
                            ? "Laufzeit wählen"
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
              <div className="dprice chrome">
                {selected ? formatEUR(selected.priceCents) : priceLabel(detail)}
              </div>

              <div className="dur-label" id="dur-label">
                Laufzeit
              </div>
              <div
                className="dur-group"
                role="radiogroup"
                aria-labelledby="dur-label"
                onKeyDown={(e) => onDurationKeyDown(e, detail)}
              >
                {detail.variants.map((v) => {
                  const isSel = v.id === selectedVariantId;
                  const out = v.stock === 0;
                  const sl = stockLabel(v.stock);
                  const focusable = isSel || (!selected && v.id === firstInStock(detail)?.id);
                  return (
                    <button
                      key={v.id}
                      ref={(el) => {
                        optionRefs.current[v.id] = el;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={isSel}
                      disabled={out}
                      tabIndex={focusable ? 0 : -1}
                      className="dur-opt"
                      onClick={() => setSelectedVariantId(v.id)}
                    >
                      <span className="dur-name">{v.label}</span>
                      <span className="dur-price">{formatEUR(v.priceCents)}</span>
                      <span className={`dur-stock avail ${sl.cls}`}>{sl.label}</span>
                    </button>
                  );
                })}
              </div>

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
                disabled={!selected || selected.stock === 0 || !canAdd(selected.id)}
                onClick={() => {
                  if (!selected) return;
                  add(detail.id, selected.id);
                  setDetail(null);
                  setCartOpen(true);
                }}
              >
                {detailSoldOut || !selected || selected.stock === 0
                  ? "Ausverkauft"
                  : canAdd(selected.id)
                    ? `In den Warenkorb · ${selected.label}`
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
              {cartNotice && <div className="notice">{cartNotice}</div>}
              {items.length === 0 ? (
                <div className="empty">
                  Dein Warenkorb ist leer.
                  <br />
                  Füge oben ein Angebot hinzu.
                </div>
              ) : (
                items.map(({ p, v, qty }) => (
                  <div className="cart-line" key={v.id}>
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
                      <span className="dur-tag">{v.label}</span>{" "}
                      <span>{formatEUR(v.priceCents)} pro Stück</span>
                      <div className="qty-ctl">
                        <button onClick={() => decrement(v.id)} aria-label="Menge verringern">
                          −
                        </button>
                        <b>{qty}</b>
                        <button
                          onClick={() => add(p.id, v.id)}
                          disabled={!canAdd(v.id)}
                          aria-label="Menge erhöhen"
                        >
                          +
                        </button>
                      </div>
                      <br />
                      <button className="rm" onClick={() => remove(v.id)}>
                        entfernen
                      </button>
                    </div>
                    <span className="lp">{formatEUR(v.priceCents * qty)}</span>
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
