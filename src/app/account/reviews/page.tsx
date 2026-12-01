import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getDurationLabel, getFormat, getT } from "@/lib/i18n/server";
import { listReviewableItems } from "@/lib/reviews";
import ReviewForm from "@/components/account/ReviewForm";
import { shortId } from "@/components/account/short-id";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("account.reviews.metaTitle") }) };
}

export const dynamic = "force-dynamic";

// Statische Sternezeile für bereits abgegebene Bewertungen.
function Stars({ rating }: { rating: number }) {
  return (
    <span className="rvv-stars" aria-hidden="true">
      {"★".repeat(rating)}
      {"☆".repeat(5 - rating)}
    </span>
  );
}

export default async function ReviewsPage() {
  const user = await requireUser("/account/reviews");

  const [items, t, tc, fmt, durationLabel] = await Promise.all([
    listReviewableItems(user.id),
    getT("account"),
    getT("common"),
    getFormat(),
    getDurationLabel(),
  ]);

  return (
    <>
      <div className="acc-head">
        <h1 className="chrome">{t("reviews.title")}</h1>
        <p className="acc-muted">{t("reviews.intro")}</p>
      </div>

      {items.length === 0 ? (
        <section className="acc-card">
          <div className="acc-empty">
            <p>{t("reviews.empty")}</p>
            <Link href="/" className="btn-primary acc-btn-inline">
              {tc("toShop")}
            </Link>
          </div>
        </section>
      ) : (
        <ul className="rvv-list">
          {items.map((item) => (
            <li key={item.id} className="acc-card rvv-item">
              <div className="rvv-head">
                <div>
                  <b>{item.title}</b>{" "}
                  <span className="acc-duration">{durationLabel(item.duration)}</span>
                  <p className="acc-muted acc-small">
                    {t("reviews.fromOrder", { id: shortId(item.order.id), date: fmt.date(item.order.createdAt) })}
                  </p>
                </div>
              </div>

              {item.review ? (
                <div className="rvv-done">
                  <div className="rvv-done-row">
                    <Stars rating={item.review.rating} />
                    <span
                      className={`acc-pill ${item.review.approved ? "acc-pill-paid" : ""}`}
                      aria-label={item.review.approved ? t("reviews.approved") : t("reviews.pending")}
                    >
                      {item.review.approved ? t("reviews.approved") : t("reviews.pending")}
                    </span>
                  </div>
                  {item.review.text && <p className="rvv-text">{item.review.text}</p>}
                </div>
              ) : (
                <ReviewForm orderItemId={item.id} />
              )}
            </li>
          ))}
        </ul>
      )}

      <style>{`
        .rvv-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 16px; }
        .rvv-item { margin-bottom: 0; }
        .rvv-head { margin-bottom: 12px; }
        .rvv-stars { color: #fbbf24; font-size: 1.1rem; letter-spacing: 2px; }
        .rvv-done-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
        .rvv-text { margin: 10px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.5; }
      `}</style>
    </>
  );
}
