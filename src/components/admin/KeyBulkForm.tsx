"use client";

import { useEffect, useRef } from "react";
import { useFormState } from "react-dom";
import { addKeys } from "@/lib/admin-actions";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

export type KeyBulkVariant = { id: string; label: string; active: boolean };

export default function KeyBulkForm({ productId, variants }: { productId: string; variants: KeyBulkVariant[] }) {
  const [state, formAction] = useFormState(addKeys, null);
  const formRef = useRef<HTMLFormElement>(null);
  const keysRef = useRef<HTMLTextAreaElement>(null);

  // Nach Erfolg nur das Key-Feld leeren – die gewählte Laufzeit bleibt für den nächsten Durchgang stehen.
  useEffect(() => {
    if (state?.ok && keysRef.current) keysRef.current.value = "";
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="a-form">
      <input type="hidden" name="productId" value={productId} />
      <label className="a-field">
        <span>Laufzeit *</span>
        <select name="variantId" className="a-input a-select" required defaultValue={variants.length === 1 ? variants[0].id : ""}>
          <option value="" disabled>
            Bitte Laufzeit wählen …
          </option>
          {variants.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
              {v.active ? "" : " (inaktiv)"}
            </option>
          ))}
        </select>
        <small className="a-hint">Die Keys landen im Pool dieser Laufzeit und werden nur bei deren Kauf ausgeliefert.</small>
      </label>
      <label className="a-field">
        <span>Keys hinzufügen (ein Key bzw. ein Zugang pro Zeile)</span>
        <textarea
          ref={keysRef}
          name="keys"
          rows={8}
          className="a-input a-mono"
          placeholder={"XXXX-XXXX-XXXX-XXXX\nbenutzer@mail.de:passwort"}
          spellCheck={false}
          autoComplete="off"
        />
        <small className="a-hint">Leerzeilen werden ignoriert, Duplikate im Pool dieses Produkts (alle Laufzeiten) übersprungen.</small>
      </label>
      <div className="a-form-actions">
        <SubmitButton className="a-btn a-btn-primary" pendingText="Wird hinzugefügt …">
          Keys hinzufügen
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
