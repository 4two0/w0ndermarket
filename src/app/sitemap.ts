import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { absoluteUrl } from "@/lib/seo";

// Sitemap für w0nder.Market: statische Seiten + jede aktive Produktseite.
// force-dynamic, damit neue Produkte sofort auftauchen (DB-Abfrage bei jedem Aufruf).
export const dynamic = "force-dynamic";

/** Rechtliche Seiten unter /legal/<slug>. */
const LEGAL_SLUGS = ["impressum", "datenschutz", "agb", "widerruf"] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/faq"), lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    ...LEGAL_SLUGS.map((slug) => ({
      url: absoluteUrl(`/legal/${slug}`),
      lastModified: now,
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
  ];

  // Nur aktive Produkte in die Sitemap aufnehmen.
  const products = await db.product.findMany({
    where: { active: true },
    select: { id: true, updatedAt: true },
  });

  const productEntries: MetadataRoute.Sitemap = products.map((p) => ({
    url: absoluteUrl(`/product/${p.id}`),
    lastModified: p.updatedAt,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...staticEntries, ...productEntries];
}
