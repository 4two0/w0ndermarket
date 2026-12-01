"use client";

import { useEffect, useRef } from "react";
import { useFormState } from "react-dom";
import { setPasswordAction, type FormState } from "@/lib/auth-actions";
import { useT } from "@/lib/i18n/client";
import SubmitButton from "@/components/account/SubmitButton";
import FormMessage from "@/components/account/FormMessage";

const initial: FormState = {};

// Für reine Discord-Konten (ohne Passwort): ein Passwort festlegen, um sich auch mit
// E-Mail + Passwort anmelden zu können. Kein aktuelles Passwort nötig.
export default function SetPasswordForm() {
  const [state, formAction] = useFormState(setPasswordAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  const t = useT("social");

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="acc-form">
      <p className="acc-muted">{t("setPassword.intro")}</p>
      <FormMessage state={state} />
      <label className="acc-field">
        <span>{t("setPassword.newPassword")}</span>
        <input type="password" name="password" autoComplete="new-password" minLength={8} required />
        <small>{t("setPassword.minHint", { min: 8 })}</small>
      </label>
      <label className="acc-field">
        <span>{t("setPassword.confirm")}</span>
        <input type="password" name="confirm" autoComplete="new-password" minLength={8} required />
      </label>
      <SubmitButton pendingText={t("setPassword.pending")} className="btn-primary acc-btn-inline">
        {t("setPassword.submit")}
      </SubmitButton>
    </form>
  );
}
