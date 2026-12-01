"use client";

import { useFormState } from "react-dom";
import { registerAction, type FormState } from "@/lib/auth-actions";
import { useT } from "@/lib/i18n/client";
import SubmitButton from "./SubmitButton";
import FormMessage from "./FormMessage";

const initial: FormState = {};

export default function RegisterForm({ next, refCode = "" }: { next: string; refCode?: string }) {
  const [state, formAction] = useFormState(registerAction, initial);
  const t = useT("auth");

  return (
    <form action={formAction} className="acc-form" noValidate>
      <input type="hidden" name="next" value={next} />
      {refCode && <input type="hidden" name="ref" value={refCode} />}
      <FormMessage state={state} />
      <label className="acc-field">
        <span>{t("fields.email")}</span>
        <input type="email" name="email" autoComplete="email" required autoFocus />
      </label>
      <label className="acc-field">
        <span>
          {t("fields.name")} <em>{t("fields.optional")}</em>
        </span>
        <input type="text" name="name" autoComplete="nickname" maxLength={60} />
      </label>
      <label className="acc-field">
        <span>{t("fields.password")}</span>
        <input type="password" name="password" autoComplete="new-password" minLength={8} required />
        <small>{t("fields.minLength", { min: 8 })}</small>
      </label>
      <label className="acc-field">
        <span>{t("fields.confirm")}</span>
        <input type="password" name="confirm" autoComplete="new-password" minLength={8} required />
      </label>
      <SubmitButton pendingText={t("register.pending")}>{t("register.submit")}</SubmitButton>
    </form>
  );
}
