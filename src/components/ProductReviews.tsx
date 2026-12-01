"use client";

import type { ReviewView } from "@/lib/products";
import { useFormat, useT } from "@/lib/i18n/client";

// Nur-Lese-Anzeige freigegebener Bewertungen mit Sterne-Rating (Produktseite).

interface ProductReviewsProps {
  reviews: ReviewView[];
  ratingAverage: number | null;
}

/** Fünf Sterne, bis `value` gefüllt. Dekorativ – echtes Label über aria-label am Container. */
function Stars({ value, label }: { value: number; label: string }) {
  const rounded = Math.round(value);
  return (
    <span className="stars" role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={i <= rounded ? "star on" : "star"} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  );
}

export default function ProductReviews({ reviews, ratingAverage }: ProductReviewsProps) {
  const t = useT("shop");
  const fmt = useFormat();

  return (
    <section className="reviews" aria-label={t("reviews.title")}>
      <div className="reviews-head">
        <h2 className="chrome">{t("reviews.title")}</h2>
        {ratingAverage !== null && (
          <span className="reviews-avg">
            <Stars value={ratingAverage} label={t("reviews.starLabel", { count: ratingAverage })} />
            <b>{t("reviews.average", { rating: fmt.number(ratingAverage) })}</b>
            <span className="muted">· {t("reviews.count", { count: reviews.length })}</span>
          </span>
        )}
      </div>

      {reviews.length === 0 ? (
        <p className="reviews-empty">{t("reviews.empty")}</p>
      ) : (
        <ul className="review-list">
          {reviews.map((r) => (
            <li className="review" key={r.id}>
              <div className="review-top">
                <Stars value={r.rating} label={t("reviews.starLabel", { count: r.rating })} />
                <span className="review-author">{r.author ?? t("reviews.anonymous")}</span>
                <span className="review-verified">{t("reviews.verified")}</span>
                <span className="review-date">{fmt.date(new Date(r.createdAtMs))}</span>
              </div>
              {r.text.trim() && <p className="review-text">{r.text}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
