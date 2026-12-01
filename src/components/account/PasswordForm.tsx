"use client";

import { useEffect, useRef } from "react";
import { useFormState } from "react-dom";
import { changePasswordAction, type FormState } from "@/lib/auth-actions";
import SubmitButton from "./SubmitButton";
import FormMessage from "./FormMessage";

const initial: FormState = {};

export default function PasswordForm() {
  const [state, formAction] = useFormState(changePasswordAction, initial);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="acc-form">
      <FormMessage state={state} />
      <label className="acc-field">
        <span>Aktuelles Passwort</span>
        <input type="password" name="current" autoComplete="current-password" required />
      </label>
      <label className="acc-field">
        <span>Neues Passwort</span>
        <input type="password" name="password" autoComplete="new-password" minLength={8} required />
        <small>Mindestens 8 Zeichen.</small>
      </label>
      <label className="acc-field">
        <span>Neues Passwort bestätigen</span>
        <input type="password" name="confirm" autoComplete="new-password" minLength={8} required />
      </label>
      <SubmitButton pendingText="Ändern …" className="btn-primary acc-btn-inline">
        Passwort ändern
      </SubmitButton>
    </form>
  );
}
