"use client";

import Link from "next/link";
import { useFormState } from "react-dom";
import { resetPasswordAction, type FormState } from "@/lib/auth-actions";
import { useT } from "@/lib/i18n/client";
import SubmitButton from "@/components/account/SubmitButton";
import FormMessage from "@/components/account/FormMessage";

const initial: FormState = {};

export default function ResetForm({ token }: { token: string }) {
  const [state, formAction] = useFormState(resetPasswordAction, initial);
  const t = useT("social");

  // Nach erfolgreichem Zurücksetzen das Formular ausblenden und zur Anmeldung leiten.
  if (state.ok) {
    return (
      <div className="acc-form">
        <FormMessage state={state} />
        <Link href="/login" className="btn-primary acc-btn-inline">
          {t("reset.toLogin")}
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="acc-form" noValidate>
      <input type="hidden" name="token" value={token} />
      <FormMessage state={state} />
      <label className="acc-field">
        <span>{t("reset.newPassword")}</span>
        <input type="password" name="password" autoComplete="new-password" minLength={8} required autoFocus />
        <small>{t("reset.minHint", { min: 8 })}</small>
      </label>
      <label className="acc-field">
        <span>{t("reset.confirm")}</span>
        <input type="password" name="confirm" autoComplete="new-password" minLength={8} required />
      </label>
      <SubmitButton pendingText={t("reset.pending")}>{t("reset.submit")}</SubmitButton>
    </form>
  );
}
