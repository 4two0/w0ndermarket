"use client";

import { useFormState } from "react-dom";
import { requestPasswordResetAction, type FormState } from "@/lib/auth-actions";
import { useT } from "@/lib/i18n/client";
import SubmitButton from "@/components/account/SubmitButton";
import FormMessage from "@/components/account/FormMessage";

const initial: FormState = {};

export default function ForgotForm() {
  const [state, formAction] = useFormState(requestPasswordResetAction, initial);
  const t = useT("social");

  return (
    <form action={formAction} className="acc-form" noValidate>
      <FormMessage state={state} />
      <label className="acc-field">
        <span>{t("forgot.emailLabel")}</span>
        <input type="email" name="email" autoComplete="email" required autoFocus />
      </label>
      <SubmitButton pendingText={t("forgot.pending")}>{t("forgot.submit")}</SubmitButton>
    </form>
  );
}
