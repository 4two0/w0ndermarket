import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProductById } from "@/lib/products";
import { getCurrentUser } from "@/lib/auth";
import { getSetting, SETTING_KEYS } from "@/lib/settings";
import { getFormat, getT } from "@/lib/i18n/server";
import SiteHeader from "@/components/SiteHeader";
import ProductPurchase from "@/components/ProductPurchase";
import ProductReviews from "@/components/ProductReviews";
import ProductGallery, { type GalleryItem } from "@/components/ProductGallery";
import RestockForm from "@/components/RestockForm";
import { toEmbedSrc } from "@/lib/uploads";

export const dynamic = "force-dynamic";

function initials(title: string): string {
  return title
    .replace(/[^A-Za-z0-9 ]/g, "")
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase();
}

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const [product, t, tc] = await Promise.all([getProductById(params.id), getT("shop"), getT("common")]);
  const title = product ? product.title : t("product.notFoundTitle");
  return { title: tc("pageTitle", { title }) };
}

export default async function ProductPage({ params }: { params: { id: string } }) {
  const [product, user, discordInvite, t, fmt] = await Promise.all([
    getProductById(params.id),
    getCurrentUser(),
    getSetting(SETTING_KEYS.discordInvite),
    getT("shop"),
    getFormat(),
  ]);

  if (!product) notFound();

  const totalStock = product.variants.reduce((s, v) => s + v.stock, 0);
  const soldOut = totalStock === 0;

  // Galerie: alle Medien des Produkts; Fallback auf das Karten-Bild (ältere Produkte).
  const galleryItems: GalleryItem[] = product.media.length
    ? product.media.map((m) => ({
        id: m.id,
        kind: m.kind,
        url: m.url,
        embedSrc: m.kind === "EMBED" ? toEmbedSrc(m.url) : undefined,
      }))
    : product.imageUrl
      ? [{ id: "primary", kind: "IMAGE", url: product.imageUrl }]
      : [];

  return (
    <>
      <SiteHeader user={user ? { role: user.role } : null} discordInvite={discordInvite} />

      <main className="product-page">
        <div className="wrap inner">
          <Link className="back-link" href="/#katalog">
            <span aria-hidden="true">←</span> {t("product.back")}
          </Link>

          <div className="product-grid">
            {/* Linke Spalte: Medien-Galerie (Bilder/Videos) oder Platzhalter */}
            <ProductGallery
              items={galleryItems}
              title={product.title}
              badge={product.badge}
              color={product.color}
              initials={initials(product.title)}
              labels={{ play: t("product.gallery.playVideo"), image: t("product.gallery.image"), video: t("product.gallery.video") }}
            />

            {/* Rechte Spalte: Infos + Kauf */}
            <div className="product-info">
              <div className="product-cat">{product.cat}</div>
              <h1 className="product-title chrome">{product.title}</h1>
              <p className="product-sub">{product.sub}</p>

              <div className="product-price">
                <span className="chrome">
                  {product.variants.length > 1
                    ? t("price.from", { price: fmt.eur(product.fromPriceCents) })
                    : fmt.eur(product.fromPriceCents)}
                </span>
                {!soldOut && <span className="product-instock avail">{t("product.inStock")}</span>}
              </div>

              {soldOut ? (
                <>
                  <div className="notice soldout-notice">{t("product.soldOutNotice")}</div>
                  <RestockForm productId={product.id} variants={product.variants} />
                </>
              ) : (
                <ProductPurchase productId={product.id} variants={product.variants} />
              )}

              {product.features.length > 0 && (
                <div className="product-block">
                  <h2>{t("product.included")}</h2>
                  <ul className="product-features">
                    {product.features.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}

              {product.description?.trim() && (
                <div className="product-block">
                  <h2>{t("product.description")}</h2>
                  <p className="product-desc">{product.description}</p>
                </div>
              )}
            </div>
          </div>

          <ProductReviews reviews={product.reviews} ratingAverage={product.ratingAverage} />
        </div>
      </main>
    </>
  );
}
