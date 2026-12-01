"use client";

import { useFormState } from "react-dom";
import { resendVerificationAction, type FormState } from "@/lib/auth-actions";
import { useT } from "@/lib/i18n/client";
import SubmitButton from "@/components/account/SubmitButton";
import FormMessage from "@/components/account/FormMessage";

const initial: FormState = {};

// Konto-Einstellungen: Status der E-Mail-Bestätigung + Button zum erneuten Senden.
export default function VerifyStatus({ verified }: { verified: boolean }) {
  const [state, formAction] = useFormState(resendVerificationAction, initial);
  const t = useT("social");

  if (verified) {
    return <p className="acc-muted">{t("account.verified")}</p>;
  }

  return (
    <form action={formAction} className="acc-form">
      <p className="acc-muted">{t("account.notVerified")}</p>
      <FormMessage state={state} />
      <SubmitButton pendingText={t("account.resendPending")} className="btn-primary acc-btn-inline">
        {t("account.resendButton")}
      </SubmitButton>
    </form>
  );
}
