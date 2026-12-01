"use client";

import { useEffect, useRef } from "react";
import { useFormState } from "react-dom";
import { addKeys } from "@/lib/admin-actions";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

export default function KeyBulkForm({ productId }: { productId: string }) {
  const [state, formAction] = useFormState(addKeys, null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="a-form">
      <input type="hidden" name="productId" value={productId} />
      <label className="a-field">
        <span>Keys hinzufügen (ein Key bzw. ein Zugang pro Zeile)</span>
        <textarea
          name="keys"
          rows={8}
          className="a-input a-mono"
          placeholder={"XXXX-XXXX-XXXX-XXXX\nbenutzer@mail.de:passwort"}
          spellCheck={false}
          autoComplete="off"
        />
        <small className="a-hint">Leerzeilen werden ignoriert, Duplikate im Pool dieses Produkts übersprungen.</small>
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
