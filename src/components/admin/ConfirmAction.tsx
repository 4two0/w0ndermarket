"use client";

import { useEffect, useState } from "react";
import { useFormState } from "react-dom";
import type { ActionState } from "@/lib/admin-actions";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

type Props = {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  fields: Record<string, string>;
  label: string;
  confirmLabel?: string;
  question?: string;
  pendingText?: string;
  variant?: "danger" | "default" | "primary";
  size?: "sm" | "md";
};

/** Zweistufiger Bestätigungs-Button (ersetzt window.confirm). */
export default function ConfirmAction({
  action,
  fields,
  label,
  confirmLabel = "Ja, bestätigen",
  question = "Wirklich fortfahren?",
  pendingText = "Bitte warten …",
  variant = "default",
  size = "md",
}: Props) {
  const [state, formAction] = useFormState(action, null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (state) setConfirming(false);
  }, [state]);

  const sizeCls = size === "sm" ? " a-btn-sm" : "";
  const variantCls = variant === "danger" ? " a-btn-danger" : variant === "primary" ? " a-btn-primary" : "";

  return (
    <div className="a-confirm">
      {!confirming ? (
        <button type="button" className={`a-btn${variantCls}${sizeCls}`} onClick={() => setConfirming(true)}>
          {label}
        </button>
      ) : (
        <form action={formAction} className="a-confirm-row">
          {Object.entries(fields).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <span className="a-confirm-q">{question}</span>
          <SubmitButton className={`a-btn${variant === "default" ? " a-btn-primary" : variantCls}${sizeCls}`} pendingText={pendingText}>
            {confirmLabel}
          </SubmitButton>
          <button type="button" className={`a-btn a-btn-ghost${sizeCls}`} onClick={() => setConfirming(false)}>
            Abbrechen
          </button>
        </form>
      )}
      <FormMessage state={state} />
    </div>
  );
}
