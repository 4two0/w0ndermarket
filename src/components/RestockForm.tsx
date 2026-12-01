"use client";

import { useState, type FormEvent } from "react";
import type { ProductVariantView } from "@/lib/products";
import { useDurationLabel, useLocale, useT } from "@/lib/i18n/client";

// Benachrichtigung bei Wiederverfügbarkeit. Postet an /api/restock (vom Commerce-Agent
// bereitgestellt): { productId, variantId?, email, locale }. Zeigt Erfolg/Fehler inline.

interface RestockFormProps {
  productId: string;
  /** Optionale Laufzeit-Auswahl; leer = "Alle Laufzeiten". */
  variants: ProductVariantView[];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RestockForm({ productId, variants }: RestockFormProps) {
  const t = useT("shop");
  const durationLabel = useDurationLabel();
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [variantId, setVariantId] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) {
      setState("error");
      setMessage(t("restockForm.invalidEmail"));
      return;
    }
    setState("sending");
    setMessage(null);
    try {
      const res = await fetch("/api/restock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          variantId: variantId || null,
          email: email.trim(),
          locale,
        }),
      });
      if (!res.ok) throw new Error("request failed");
      setState("ok");
      setMessage(t("restockForm.success"));
      setEmail("");
    } catch {
      setState("error");
      setMessage(t("restockForm.error"));
    }
  }

  if (state === "ok") {
    return (
      <div className="restock ok" role="status">
        <strong>{t("restockForm.title")}</strong>
        <p>{message}</p>
      </div>
    );
  }

  return (
    <form className="restock" onSubmit={onSubmit} noValidate>
      <strong>{t("restockForm.title")}</strong>
      <p>{t("restockForm.text")}</p>

      <label className="restock-field">
        <span>{t("restockForm.email")}</span>
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t("restockForm.emailPlaceholder")}
        />
      </label>

      {variants.length > 1 && (
        <label className="restock-field">
          <span>{t("restockForm.durationLabel")}</span>
          <select value={variantId} onChange={(e) => setVariantId(e.target.value)}>
            <option value="">{t("restockForm.durationAny")}</option>
            {variants.map((v) => (
              <option key={v.id} value={v.id}>
                {durationLabel(v.duration)}
              </option>
            ))}
          </select>
        </label>
      )}

      {state === "error" && message && (
        <p className="restock-msg err" role="alert">
          {message}
        </p>
      )}

      <button className="btn-primary" type="submit" disabled={state === "sending"}>
        {state === "sending" ? t("restockForm.submitting") : t("restockForm.submit")}
      </button>
    </form>
  );
}
