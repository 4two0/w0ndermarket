"use client";

import { useEffect, useRef, useState } from "react";
import { useFormState } from "react-dom";
import { addKeys } from "@/lib/admin-actions";
import { useT } from "@/lib/i18n/client";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

export type KeyBulkVariant = { id: string; label: string; active: boolean };

// Erste Spalte einer CSV-/Textzeile herausziehen (Trennzeichen: Komma, Semikolon oder Tab),
// einfache Anführungszeichen entfernen. Pro Zeile ein Key.
function keysFromCsv(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const first = line.split(/[,;\t]/)[0] ?? "";
      return first.trim().replace(/^"(.*)"$/, "$1").trim();
    })
    .filter(Boolean);
}

export default function KeyBulkForm({ productId, variants }: { productId: string; variants: KeyBulkVariant[] }) {
  const [state, formAction] = useFormState(addKeys, null);
  const formRef = useRef<HTMLFormElement>(null);
  const keysRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [imported, setImported] = useState(0);
  const t = useT("admin");

  // Nach Erfolg nur das Key-Feld leeren – die gewählte Laufzeit bleibt für den nächsten Durchgang stehen.
  useEffect(() => {
    if (state?.ok && keysRef.current) {
      keysRef.current.value = "";
      setImported(0);
    }
  }, [state]);

  // CSV-/TXT-Datei lokal einlesen und die Keys ins Textfeld übernehmen (nichts wird hochgeladen).
  async function onCsvChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const keys = keysFromCsv(text);
    if (keysRef.current) {
      const existing = keysRef.current.value.trim();
      keysRef.current.value = (existing ? existing + "\n" : "") + keys.join("\n");
    }
    setImported(keys.length);
    if (fileRef.current) fileRef.current.value = "";
  }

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
      <div className="a-csv-import">
        <label className="a-btn a-btn-ghost a-btn-sm a-csv-label">
          {t("bulk.csvImport")}
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            className="a-csv-input"
            onChange={onCsvChange}
          />
        </label>
        <small className="a-hint">
          {imported > 0 ? t("bulk.csvImported", { count: imported }) : t("bulk.csvHint")}
        </small>
      </div>
      <div className="a-form-actions">
        <SubmitButton className="a-btn a-btn-primary" pendingText={t("bulk.pending")}>
          {t("bulk.submit")}
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
