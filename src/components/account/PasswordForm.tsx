"use client";

import { useEffect, useRef } from "react";
import { useFormState } from "react-dom";
import { changePasswordAction, type FormState } from "@/lib/auth-actions";
import { useT } from "@/lib/i18n/client";
import SubmitButton from "./SubmitButton";
import FormMessage from "./FormMessage";

const initial: FormState = {};

export default function PasswordForm() {
  const [state, formAction] = useFormState(changePasswordAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  const t = useT("account");

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="acc-form">
      <FormMessage state={state} />
      <label className="acc-field">
        <span>{t("settings.currentPassword")}</span>
        <input type="password" name="current" autoComplete="current-password" required />
      </label>
      <label className="acc-field">
        <span>{t("settings.newPassword")}</span>
        <input type="password" name="password" autoComplete="new-password" minLength={8} required />
        <small>{t("settings.newPasswordHint", { min: 8 })}</small>
      </label>
      <label className="acc-field">
        <span>{t("settings.confirmPassword")}</span>
        <input type="password" name="confirm" autoComplete="new-password" minLength={8} required />
      </label>
      <SubmitButton pendingText={t("settings.changing")} className="btn-primary acc-btn-inline">
        {t("settings.submitPassword")}
      </SubmitButton>
    </form>
  );
}
