import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getFormat, getT } from "@/lib/i18n/server";
import { listWishlist } from "@/lib/wishlist";
import WishlistButton from "@/components/WishlistButton";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("account.wishlist.title") }) };
}

export const dynamic = "force-dynamic";

export default async function WishlistPage() {
  const user = await requireUser("/account/wishlist");
  const [items, t, fmt] = await Promise.all([listWishlist(user.id), getT("account"), getFormat()]);

  return (
    <>
      <div className="acc-head">
        <h1 className="chrome">{t("wishlist.title")}</h1>
        <p className="acc-muted">{t("wishlist.intro")}</p>
      </div>

      <section className="acc-card">
        {items.length === 0 ? (
          <p className="acc-muted">
            {t("wishlist.empty")} <Link href="/#katalog" className="acc-link">{t("wishlist.browse")}</Link>
          </p>
        ) : (
          <ul className="acc-wishlist">
            {items.map((p) => (
              <li key={p.id} className="acc-wishlist-item">
                <Link href={`/product/${encodeURIComponent(p.id)}`} className="acc-wishlist-main">
                  <span className="acc-wishlist-thumb" aria-hidden="true">
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.imageUrl} alt="" />
                    ) : (
                      <span style={{ background: `linear-gradient(135deg, ${p.color}, ${p.color}aa)` }} />
                    )}
                  </span>
                  <span className="acc-wishlist-info">
                    <strong>{p.title}</strong>
                    <span className="acc-muted">{p.cat}</span>
                  </span>
                </Link>
                <span className="acc-wishlist-price chrome">
                  {p.variants.length > 1
                    ? t("wishlist.fromPrice", { price: fmt.eur(p.fromPriceCents) })
                    : fmt.eur(p.fromPriceCents)}
                </span>
                <WishlistButton productId={p.id} initialInList loggedIn variant="icon" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
