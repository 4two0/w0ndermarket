"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Product, ProductVariantView } from "@/lib/products";
import type { Formatters } from "@/lib/format";
import type { Translator } from "@/lib/i18n/translate";
import type { Messages } from "@/lib/i18n/messages";
import { useDurationLabel, useFormat, useLocale, useT } from "@/lib/i18n/client";
import { INTL_TAGS } from "@/lib/i18n/config";
import { CART_STORAGE_KEY, LEGACY_CART_STORAGE_KEY } from "@/lib/cart-storage";
import SiteHeader, { type HeaderUser } from "./SiteHeader";
import WishlistButton from "./WishlistButton";
import PayPalCheckout from "./PayPalCheckout";

/** Eine Warenkorb-Zeile = ein Produkt in einer Laufzeit. */
interface CartLine {
  productId: string;
  variantId: string;
  qty: number;
}
type Cart = Record<string, CartLine>; // variantId -> Zeile
const MAX_PER_LINE = 10;

/** Sortier-Optionen des Katalogs. */
type SortKey = "newest" | "priceAsc" | "priceDesc" | "name";

interface ShopProps {
  /** Aktive Produkte inkl. aktiver Laufzeit-Varianten und deren freiem Bestand. */
  products: Product[];
  user: HeaderUser | null;
  /** Server-gerenderter Hero-Bereich (Startseite). */
  hero?: ReactNode;
  /** Server-gerenderte Zusatz-Sektionen unter dem Katalog (Startseite). */
  sections?: ReactNode;
  /** Discord-Einladungslink für die Kopfzeile (aus den Einstellungen). */
  discordInvite?: string;
  /** Guthaben des angemeldeten Nutzers in Cent (für die „Guthaben einsetzen"-Option). */
  balanceCents?: number;
  /** Produkt-IDs auf der Merkliste des Nutzers (Herz-Status auf den Karten). */
  wishlisted?: string[];
  /** Produkt-IDs der Bestseller (für das „Bestseller"-Badge). */
  bestsellerIds?: string[];
  /** Öffentliche PayPal-Client-ID (leer = PayPal-Button wird nicht angezeigt). */
  paypalClientId?: string;
  /** Ist Krypto (NOWPayments) konfiguriert? (true = Krypto-Button anzeigen). */
  cryptoEnabled?: boolean;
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

export default function Shop({
  products,
  user,
  hero,
  sections,
  discordInvite,
  balanceCents = 0,
  wishlisted = [],
  bestsellerIds = [],
  paypalClientId = "",
  cryptoEnabled = false,
}: ShopProps) {
  const t = useT("shop");
  const tc = useT("common");
  const tw = useT("wallet");
  const fmt = useFormat();
  const locale = useLocale();
  const durationLabel = useDurationLabel();
  const [cart, setCart] = useState<Cart>({});
  const [cartLoaded, setCartLoaded] = useState(false);
  const [cartAdjusted, setCartAdjusted] = useState(false);
  const [canceled, setCanceled] = useState(false);
  /** null = alle Kategorien. */
  const [activeCat, setActiveCat] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("newest");
  const [cartOpen, setCartOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // [COMMERCE] Gutscheincode + Guthaben-Einsatz werden an /api/checkout übergeben.
  const [coupon, setCoupon] = useState("");
  const [useBalance, setUseBalance] = useState(false);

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
      const params = new URLSearchParams(window.location.search);
      setCanceled(params.get("canceled") === "1");
      // Von der Produktseite kommend (?cart=1) den Warenkorb direkt öffnen.
      if (params.get("cart") === "1") setCartOpen(true);
    } catch {}
  }, [variantIndex, products]);

  useEffect(() => {
    if (!cartLoaded) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ v: 2, lines: Object.values(cart) }));
    } catch {}
  }, [cart, cartLoaded]);

  const cats = useMemo(() => Array.from(new Set(products.map((p) => p.cat))), [products]);
  const wishSet = useMemo(() => new Set(wishlisted), [wishlisted]);
  const bestSet = useMemo(() => new Set(bestsellerIds), [bestsellerIds]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = products.filter((p) => {
      if (activeCat !== null && p.cat !== activeCat) return false;
      if (!q) return true;
      return `${p.title} ${p.sub} ${p.cat}`.toLowerCase().includes(q);
    });
    const collator = new Intl.Collator(INTL_TAGS[locale], { sensitivity: "base", numeric: true });
    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (sort) {
        case "priceAsc":
          return a.fromPriceCents - b.fromPriceCents;
        case "priceDesc":
          return b.fromPriceCents - a.fromPriceCents;
        case "name":
          return collator.compare(a.title, b.title);
        case "newest":
        default:
          return b.createdAtMs - a.createdAtMs;
      }
    });
    return sorted;
  }, [products, activeCat, query, sort, locale]);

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

  async function checkout() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map(({ p, v, qty }) => ({ productId: p.id, variantId: v.id, qty })),
          couponCode: coupon.trim() || undefined,
          useBalance: useBalance || undefined,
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

  // [COMMERCE] Krypto-Checkout (NOWPayments): gehostete Rechnung, danach Weiterleitung dorthin.
  async function cryptoCheckout() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/crypto/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map(({ p, v, qty }) => ({ productId: p.id, variantId: v.id, qty })),
          couponCode: coupon.trim() || undefined,
          useBalance: useBalance || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        throw new Error(data.error || t("cart.checkoutFailed"));
      }
      window.location.href = data.url; // Weiterleitung zu NOWPayments
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("cart.checkoutFailed"));
      setLoading(false);
    }
  }

  const filtersActive = activeCat !== null || query.trim() !== "";

  return (
    <>
      <SiteHeader user={user} cartCount={totalQty} onCartClick={() => setCartOpen(true)} discordInvite={discordInvite} />

      {hero}

      <main id="katalog">
        <div className="wrap inner">
          {canceled && <div className="notice">{t("catalog.canceled")}</div>}
          <div className="section-head">
            <h2 className="chrome">{t("catalog.title")}</h2>
            <span style={{ color: "var(--muted)", fontSize: ".9rem" }}>
              {t("catalog.offers", { count: list.length })}
            </span>
          </div>

          <div className="shop-toolbar">
            <label className="search">
              <span className="sr-only">{t("toolbar.searchLabel")}</span>
              <svg className="search-ic" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
                <path d="m20 20-3.2-3.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("toolbar.searchPlaceholder")}
                aria-label={t("toolbar.searchLabel")}
              />
            </label>
            <label className="sortbox">
              <span className="sr-only">{t("toolbar.sortLabel")}</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label={t("toolbar.sortLabel")}>
                <option value="newest">{t("toolbar.sortNewest")}</option>
                <option value="priceAsc">{t("toolbar.sortPriceAsc")}</option>
                <option value="priceDesc">{t("toolbar.sortPriceDesc")}</option>
                <option value="name">{t("toolbar.sortName")}</option>
              </select>
            </label>
          </div>

          <div className="filters" role="group" aria-label={t("catalog.filterLabel")}>
            <button className="chip" aria-pressed={activeCat === null} onClick={() => setActiveCat(null)}>
              {t("catalog.all")}
            </button>
            {cats.map((c) => (
              <button key={c} className="chip" aria-pressed={c === activeCat} onClick={() => setActiveCat(c)}>
                {c}
              </button>
            ))}
          </div>

          {list.length === 0 ? (
            <div className="empty">
              {filtersActive ? t("toolbar.noResults") : t("catalog.empty")}
              {filtersActive && (
                <>
                  <br />
                  <button
                    className="link-btn"
                    onClick={() => {
                      setActiveCat(null);
                      setQuery("");
                    }}
                  >
                    {t("toolbar.reset")}
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="grid">
              {list.map((p) => {
                const av = productAvailability(p, t);
                const soldOut = totalStock(p) === 0;
                const single = p.variants.length === 1 ? p.variants[0] : null;
                const addable = single ? canAdd(single.id) : !soldOut;
                return (
                  <article key={p.id} className="card">
                    <div
                      className="thumb"
                      style={
                        p.imageUrl
                          ? undefined
                          : { background: `linear-gradient(135deg, ${p.color}, ${p.color}aa)` }
                      }
                    >
                      {p.badge && <span className="tag">{p.badge}</span>}
                      {bestSet.has(p.id) && <span className="tag tag-bestseller">{t("badges.bestseller")}</span>}
                      <span className="card-wish">
                        <WishlistButton productId={p.id} initialInList={wishSet.has(p.id)} loggedIn={!!user} />
                      </span>
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="thumb-img" src={p.imageUrl} alt="" loading="lazy" />
                      ) : (
                        <span className="glyph">{initials(p.title)}</span>
                      )}
                    </div>
                    <div className="card-body">
                      <h3>
                        <Link className="card-link" href={`/product/${p.id}`}>
                          {p.title}
                        </Link>
                      </h3>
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
                      {single ? (
                        <button
                          className="add"
                          disabled={!addable}
                          onClick={() => add(p.id, single.id)}
                        >
                          {soldOut
                            ? t("stock.soldOut")
                            : addable
                              ? t("card.addToCart")
                              : t("card.maxInCart")}
                        </button>
                      ) : (
                        <Link className="add add-link" href={`/product/${p.id}`}>
                          {soldOut ? t("stock.soldOut") : t("card.chooseDuration")}
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {sections}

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
                      style={{ background: `linear-gradient(135deg, ${p.color}, ${p.color}aa)` }}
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
                        <button onClick={() => add(p.id, v.id)} disabled={!canAdd(v.id)} aria-label={t("cart.increase")}>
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
                <div style={{ color: "var(--warn)", fontSize: ".85rem", marginBottom: 10 }}>{error}</div>
              )}
              {/* [COMMERCE] Gutscheincode + Guthaben einsetzen */}
              <div className="cart-coupon">
                <label className="cart-coupon-label" htmlFor="cart-coupon">
                  {tw("coupon.label")}
                </label>
                <input
                  id="cart-coupon"
                  className="cart-coupon-input"
                  type="text"
                  autoComplete="off"
                  placeholder={tw("coupon.placeholder")}
                  value={coupon}
                  onChange={(e) => setCoupon(e.target.value.toUpperCase())}
                  disabled={loading}
                />
              </div>
              {balanceCents > 0 && (
                <label className="cart-balance">
                  <input
                    type="checkbox"
                    checked={useBalance}
                    onChange={(e) => setUseBalance(e.target.checked)}
                    disabled={loading}
                  />
                  <span>
                    {tw("checkout.useBalance")}{" "}
                    <span className="cart-balance-avail">
                      {tw("checkout.balanceAvailable", { amount: fmt.eur(balanceCents) })}
                    </span>
                  </span>
                </label>
              )}
              <div className="total-row">
                <span className="t">{tc("total")}</span>
                <b>{fmt.eur(totalCents)}</b>
              </div>
              <button className="btn-primary" disabled={items.length === 0 || loading} onClick={checkout}>
                {loading ? t("cart.redirecting") : t("cart.checkout")}
              </button>
              {/* [COMMERCE] Weitere Zahlarten (nur wenn konfiguriert und Betrag > 0):
                  PayPal-Smart-Button und/oder Krypto (NOWPayments). */}
              {(paypalClientId || cryptoEnabled) && items.length > 0 && totalCents > 0 && (
                <div className="cart-altpay">
                  <div className="cart-paydivider">
                    <span>{t("cart.orPay")}</span>
                  </div>
                  {paypalClientId && (
                    <PayPalCheckout
                      clientId={paypalClientId}
                      genericError={t("cart.paypalFailed")}
                      onError={(msg) => {
                        setError(msg);
                        setLoading(false);
                      }}
                      onStart={() => setError(null)}
                      getPayload={() => ({
                        items: items.map(({ p, v, qty }) => ({ productId: p.id, variantId: v.id, qty })),
                        couponCode: coupon.trim() || undefined,
                        useBalance: useBalance || undefined,
                      })}
                    />
                  )}
                  {cryptoEnabled && (
                    <button className="btn-crypto" disabled={loading} onClick={cryptoCheckout}>
                      <span aria-hidden="true">₿</span> {t("cart.payCrypto")}
                    </button>
                  )}
                </div>
              )}
            </div>
          </aside>
        </>
      )}
    </>
  );
}
