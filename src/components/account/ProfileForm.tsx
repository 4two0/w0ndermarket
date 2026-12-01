"use client";

import { useFormState } from "react-dom";
import { updateProfileAction, type FormState } from "@/lib/auth-actions";
import { useT } from "@/lib/i18n/client";
import SubmitButton from "./SubmitButton";
import FormMessage from "./FormMessage";

const initial: FormState = {};

export default function ProfileForm({ name, email }: { name: string; email: string }) {
  const [state, formAction] = useFormState(updateProfileAction, initial);
  const t = useT("account");

  return (
    <form action={formAction} className="acc-form">
      <FormMessage state={state} />
      <label className="acc-field">
        <span>{t("settings.email")}</span>
        <input type="email" value={email} disabled readOnly />
      </label>
      <label className="acc-field">
        <span>{t("settings.displayName")}</span>
        <input type="text" name="name" defaultValue={name} maxLength={60} autoComplete="nickname" />
        <small>{t("settings.displayNameHint")}</small>
      </label>
      <SubmitButton pendingText={t("settings.saving")} className="btn-primary acc-btn-inline">
        {t("settings.save")}
      </SubmitButton>
    </form>
  );
}
