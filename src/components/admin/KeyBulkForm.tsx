"use client";

import { useEffect, useRef } from "react";
import { useFormState } from "react-dom";
import { addKeys } from "@/lib/admin-actions";
import { useT } from "@/lib/i18n/client";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

export type KeyBulkVariant = { id: string; label: string; active: boolean };

export default function KeyBulkForm({ productId, variants }: { productId: string; variants: KeyBulkVariant[] }) {
  const [state, formAction] = useFormState(addKeys, null);
  const formRef = useRef<HTMLFormElement>(null);
  const keysRef = useRef<HTMLTextAreaElement>(null);
  const t = useT("admin");

  // Nach Erfolg nur das Key-Feld leeren – die gewählte Laufzeit bleibt für den nächsten Durchgang stehen.
  useEffect(() => {
    if (state?.ok && keysRef.current) keysRef.current.value = "";
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="a-form">
      <input type="hidden" name="productId" value={productId} />
      <label className="a-field">
        <span>{t("bulk.duration")}</span>
        <select name="variantId" className="a-input a-select" required defaultValue={variants.length === 1 ? variants[0].id : ""}>
          <option value="" disabled>
            {t("bulk.choose")}
          </option>
          {variants.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
              {v.active ? "" : t("bulk.inactiveSuffix")}
            </option>
          ))}
        </select>
        <small className="a-hint">{t("bulk.durationHint")}</small>
      </label>
      <label className="a-field">
        <span>{t("bulk.keysLabel")}</span>
        <textarea
          ref={keysRef}
          name="keys"
          rows={8}
          className="a-input a-mono"
          placeholder={t("bulk.placeholder")}
          spellCheck={false}
          autoComplete="off"
        />
        <small className="a-hint">{t("bulk.keysHint")}</small>
      </label>
      <div className="a-form-actions">
        <SubmitButton className="a-btn a-btn-primary" pendingText={t("bulk.pending")}>
          {t("bulk.submit")}
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
