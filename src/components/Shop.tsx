"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { Product, ProductVariantView } from "@/lib/products";
import type { Formatters } from "@/lib/format";
import type { Translator } from "@/lib/i18n/translate";
import type { Messages } from "@/lib/i18n/messages";
import { useDurationLabel, useFormat, useT } from "@/lib/i18n/client";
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

type ShopT = Translator<Messages["shop"]>;

function stockLabel(n: number, t: ShopT): { label: string; cls: string } {
  if (n === 0) return { label: t("stock.soldOut"), cls: "out" };
  if (n <= 3) return { label: t("stock.low", { count: n }), cls: "low" };
  return { label: t("stock.available"), cls: "" };
}

/** Verfügbarkeit auf Produktebene (Karte). */
function productAvailability(p: Product, t: ShopT): { label: string; cls: string } {
  if (p.variants.length === 1) return stockLabel(p.variants[0].stock, t);
  return totalStock(p) === 0 ? { label: t("stock.soldOut"), cls: "out" } : { label: t("stock.available"), cls: "" };
}

/** "ab"-Preis nur, wenn es mehrere Laufzeiten gibt. */
function priceLabel(p: Product, t: ShopT, fmt: Formatters): string {
  return p.variants.length > 1 ? t("price.from", { price: fmt.eur(p.fromPriceCents) }) : fmt.eur(p.fromPriceCents);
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
  const t = useT("shop");
  const tc = useT("common");
  const fmt = useFormat();
  const durationLabel = useDurationLabel();
  const [cart, setCart] = useState<Cart>({});
  const [cartLoaded, setCartLoaded] = useState(false);
  const [cartAdjusted, setCartAdjusted] = useState(false);
  const [canceled, setCanceled] = useState(false);
  /** null = alle Kategorien. */
  const [activeCat, setActiveCat] = useState<string | null>(null);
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
    if (changed) setCartAdjusted(true);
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

  const cats = useMemo(() => Array.from(new Set(products.map((p) => p.cat))), [products]);
  const list = useMemo(
    () => products.filter((p) => activeCat === null || p.cat === activeCat),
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
        throw new Error(data.error || t("cart.checkoutFailed"));
      }
      window.location.href = data.url; // Weiterleitung zu Stripe
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("cart.checkoutFailed"));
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
          <img className="logo" src="/logo.png" alt={t("hero.logoAlt")} />
          <p>{t("hero.tagline")}</p>
          <a className="cta" href="#katalog">
            {t("hero.cta")}
          </a>
          <div className="stats">
            <div className="stat">
              <b className="chrome">{fmt.number(customerCount)}</b>
              <span>{tc("customer")}</span>
            </div>
            <div className="stat">
              <b className="chrome">24/7</b>
              <span>{t("hero.support")}</span>
            </div>
          </div>
        </div>
      </section>

      <main id="katalog">
        <div className="wrap inner">
          {canceled && (
            <div className="notice">{t("catalog.canceled")}</div>
          )}
          <div className="section-head">
            <h2 className="chrome">{t("catalog.title")}</h2>
            <span style={{ color: "var(--muted)", fontSize: ".9rem" }}>
              {t("catalog.offers", { count: list.length })}
            </span>
          </div>

          <div className="filters" role="group" aria-label={t("catalog.filterLabel")}>
            <button className="chip" aria-pressed={activeCat === null} onClick={() => setActiveCat(null)}>
              {t("catalog.all")}
            </button>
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
            <div className="empty">{t("catalog.empty")}</div>
          ) : (
            <div className="grid">
              {list.map((p) => {
                const av = productAvailability(p, t);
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
                          {p.variants.map((v) => durationLabel(v.duration)).join(" · ")}
                        </div>
                      )}
                      <div className="card-foot">
                        <span className="price chrome">{priceLabel(p, t, fmt)}</span>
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
                          ? t("stock.soldOut")
                          : !single
                            ? t("card.chooseDuration")
                            : addable
                              ? t("card.addToCart")
                              : t("card.maxInCart")}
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
          <span>{t("footer.copyright", { year: String(new Date().getFullYear()) })}</span>
        </div>
      </footer>

      {/* Produktdetail */}
      {detail && (
        <>
          <div className="scrim" onClick={() => setDetail(null)} />
          <aside className="panel detail" aria-label={t("detail.aria")}>
            <div className="panel-head">
              <h2 className="chrome">{t("detail.title")}</h2>
              <button className="x" onClick={() => setDetail(null)} aria-label={t("detail.close")}>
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
                {selected ? fmt.eur(selected.priceCents) : priceLabel(detail, t, fmt)}
              </div>

              <div className="dur-label" id="dur-label">
                {t("detail.duration")}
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
                  const sl = stockLabel(v.stock, t);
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
                      <span className="dur-name">{durationLabel(v.duration)}</span>
                      <span className="dur-price">{fmt.eur(v.priceCents)}</span>
                      <span className={`dur-stock avail ${sl.cls}`}>{sl.label}</span>
                    </button>
                  );
                })}
              </div>

              {detail.features.length > 0 && (
                <>
                  <strong>{t("detail.included")}</strong>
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
                  ? t("stock.soldOut")
                  : canAdd(selected.id)
                    ? t("detail.addWithDuration", { duration: durationLabel(selected.duration) })
                    : t("card.maxInCart")}
              </button>
            </div>
          </aside>
        </>
      )}

      {/* Warenkorb */}
      {cartOpen && (
        <>
          <div className="scrim" onClick={() => setCartOpen(false)} />
          <aside className="panel" aria-label={t("cart.aria")}>
            <div className="panel-head">
              <h2 className="chrome">{t("cart.title")}</h2>
              <button className="x" onClick={() => setCartOpen(false)} aria-label={t("detail.close")}>
                ✕
              </button>
            </div>
            <div className="panel-body">
              {cartAdjusted && <div className="notice">{t("cart.adjusted")}</div>}
              {items.length === 0 ? (
                <div className="empty">
                  {t("cart.empty")}
                  <br />
                  {t("cart.emptyHint")}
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
                      <span className="dur-tag">{durationLabel(v.duration)}</span>{" "}
                      <span>{t("cart.perUnit", { price: fmt.eur(v.priceCents) })}</span>
                      <div className="qty-ctl">
                        <button onClick={() => decrement(v.id)} aria-label={t("cart.decrease")}>
                          −
                        </button>
                        <b>{qty}</b>
                        <button
                          onClick={() => add(p.id, v.id)}
                          disabled={!canAdd(v.id)}
                          aria-label={t("cart.increase")}
                        >
                          +
                        </button>
                      </div>
                      <br />
                      <button className="rm" onClick={() => remove(v.id)}>
                        {t("cart.remove")}
                      </button>
                    </div>
                    <span className="lp">{fmt.eur(v.priceCents * qty)}</span>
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
                <span className="t">{tc("total")}</span>
                <b>{fmt.eur(totalCents)}</b>
              </div>
              <button
                className="btn-primary"
                disabled={items.length === 0 || loading}
                onClick={checkout}
              >
                {loading ? t("cart.redirecting") : t("cart.checkout")}
              </button>
            </div>
          </aside>
        </>
      )}
    </>
  );
}
