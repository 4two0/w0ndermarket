"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import { useT } from "@/lib/i18n/client";
import { submitReview, type ReviewFormState } from "@/app/account/reviews/actions";
import SubmitButton from "./SubmitButton";

// Sternebewertung (1–5) plus Textfeld. Schickt die Bewertung über eine Server Action ab.

const initial: ReviewFormState = {};

export default function ReviewForm({ orderItemId }: { orderItemId: string }) {
  const t = useT("account");
  const [state, formAction] = useFormState(submitReview, initial);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);

  const shown = hover || rating;

  return (
    <form action={formAction} className="acc-form rv-form">
      {state.error && (
        <p className="acc-alert acc-alert-error" role="alert">
          {state.error}
        </p>
      )}
      <input type="hidden" name="orderItemId" value={orderItemId} />
      <input type="hidden" name="rating" value={rating} />

      <div
        className="rv-stars"
        role="radiogroup"
        aria-label={t("reviews.ratingLabel")}
        onMouseLeave={() => setHover(0)}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            className={`rv-star ${n <= shown ? "rv-star-on" : ""}`}
            role="radio"
            aria-checked={rating === n}
            aria-label={t("reviews.starsValue", { count: n })}
            onMouseEnter={() => setHover(n)}
            onClick={() => setRating(n)}
          >
            ★
          </button>
        ))}
      </div>

      <label className="acc-field">
        <span>{t("reviews.textLabel")}</span>
        <textarea name="text" className="rv-textarea" rows={3} maxLength={2000} placeholder={t("reviews.textPlaceholder")} />
      </label>

      <SubmitButton pendingText={t("reviews.sending")} className="btn-primary acc-btn-inline">
        {t("reviews.submit")}
      </SubmitButton>

      <style>{`
        .rv-form { gap: 10px; }
        .rv-stars { display: flex; gap: 2px; }
        .rv-star {
          background: none; border: none; cursor: pointer; padding: 0 2px;
          font-size: 1.7rem; line-height: 1; color: var(--line);
          transition: color .12s ease, transform .12s ease;
        }
        .rv-star:hover { transform: scale(1.1); }
        .rv-star-on { color: #fbbf24; }
        .rv-star:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
        .rv-textarea {
          width: 100%; background: var(--bg); color: var(--fg);
          border: 1px solid var(--line); border-radius: 10px;
          padding: 11px 13px; font: inherit; font-size: 1rem; resize: vertical; min-height: 72px;
        }
        .rv-textarea:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px rgba(59,130,246,.25); }
      `}</style>
    </form>
  );
}
