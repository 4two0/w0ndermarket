import type { Metadata } from "next";

// SEO-Helfer für w0nder.Market: absolute URLs, Produkt-Metadaten (OpenGraph/Twitter)
// und schema.org JSON-LD. Bewusst OHNE "use client" – wird nur serverseitig genutzt.

/** Basis-URL des Shops (ohne abschließenden Schrägstrich). */
function baseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_BASE_URL || "https://w0nder.eu";
  return raw.replace(/\/+$/, "");
}

/**
 * Macht aus einem Pfad eine absolute URL. Bereits absolute URLs (http/https)
 * werden unverändert zurückgegeben.
 */
export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${baseUrl()}${clean}`;
}

/** Minimale Produktform, die für die Metadaten benötigt wird. */
interface MetadataProduct {
  title: string;
  sub: string;
  description?: string | null;
  imageUrl?: string | null;
}

/** Minimale Produktform für das JSON-LD. */
interface JsonLdProduct {
  id: string;
  title: string;
  sub: string;
  description?: string | null;
  imageUrl?: string | null;
}

/**
 * Next.js `Metadata` für eine Produktseite: Titel, Beschreibung sowie
 * OpenGraph- und Twitter-Karten. Bild: das Produktbild (absolut gemacht),
 * sonst das Standard-Logo.
 */
export function productMetadata(product: MetadataProduct): Metadata {
  const title = product.title;
  const description = (product.description?.trim() || product.sub || "").trim();
  const image = absoluteUrl(product.imageUrl || "/logo.png");

  return {
    title,
    description,
    openGraph: {
      type: "website",
      title,
      description,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

/**
 * schema.org `Product` JSON-LD als einfaches Objekt (von der Seite in einem
 * <script type="application/ld+json"> gerendert). `aggregateRating` nur,
 * wenn es tatsächlich Bewertungen gibt.
 */
export function productJsonLd(
  product: JsonLdProduct,
  opts: { ratingAverage: number | null; reviewCount: number; priceFromCents: number; inStock: boolean },
): object {
  const description = (product.description?.trim() || product.sub || "").trim();

  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description,
    image: absoluteUrl(product.imageUrl || "/logo.png"),
    url: absoluteUrl(`/product/${product.id}`),
    offers: {
      "@type": "Offer",
      priceCurrency: "EUR",
      // Preis in Euro (aus Cent), mit zwei Nachkommastellen.
      price: (opts.priceFromCents / 100).toFixed(2),
      availability: opts.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: absoluteUrl(`/product/${product.id}`),
    },
  };

  if (opts.reviewCount > 0 && opts.ratingAverage != null) {
    data.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: opts.ratingAverage,
      reviewCount: opts.reviewCount,
    };
  }

  return data;
}

/**
 * schema.org JSON-LD für die Startseite: Organisation und Website.
 */
export function siteJsonLd(): object {
  const url = absoluteUrl("/");
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: "w0nder.Market",
        url,
        logo: absoluteUrl("/logo.png"),
      },
      {
        "@type": "WebSite",
        name: "w0nder.Market",
        url,
      },
    ],
  };
}
