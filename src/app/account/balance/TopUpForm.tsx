"use client";

import { useState, type FormEvent } from "react";
import { useT, useFormat } from "@/lib/i18n/client";

// Aufladeformular: ruft /api/wallet/topup auf und leitet zur Stripe-Checkout-Seite weiter.
// Gleiches Muster wie der Shop-Checkout (Fetch → window.location auf die zurückgegebene URL).

export default function TopUpForm({ minCents }: { minCents: number }) {
  const t = useT("wallet");
  const fmt = useFormat();
  const [amount, setAmount] = useState("20");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const euros = Number(amount.replace(",", "."));
    if (!Number.isFinite(euros) || Math.round(euros * 100) < minCents) {
      setError(t("balance.invalidAmount", { min: fmt.eur(minCents) }));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/wallet/topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountEuros: euros }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || t("balance.error"));
      window.location.href = data.url;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("balance.error"));
      setLoading(false);
    }
  }

  return (
    <form className="acc-form" onSubmit={onSubmit}>
      {error && (
        <p className="acc-alert acc-alert-error" role="alert">
          {error}
        </p>
      )}
      <label className="acc-field">
        <span>{t("balance.amountLabel")}</span>
        <input
          type="number"
          inputMode="decimal"
          min={minCents / 100}
          step="1"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={t("balance.amountPlaceholder")}
          disabled={loading}
          required
        />
        <small>{t("balance.minHint", { min: fmt.eur(minCents) })}</small>
      </label>
      <button type="submit" className="btn-primary acc-btn-inline" disabled={loading}>
        {loading ? t("balance.redirecting") : t("balance.topUpCta")}
      </button>
    </form>
  );
}
