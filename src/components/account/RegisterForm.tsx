"use client";

import { useFormState } from "react-dom";
import { registerAction, type FormState } from "@/lib/auth-actions";
import SubmitButton from "./SubmitButton";
import FormMessage from "./FormMessage";

const initial: FormState = {};

export default function RegisterForm({ next }: { next: string }) {
  const [state, formAction] = useFormState(registerAction, initial);

  return (
    <form action={formAction} className="acc-form" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormMessage state={state} />
      <label className="acc-field">
        <span>E-Mail</span>
        <input type="email" name="email" autoComplete="email" required autoFocus />
      </label>
      <label className="acc-field">
        <span>
          Name <em>(optional)</em>
        </span>
        <input type="text" name="name" autoComplete="nickname" maxLength={60} />
      </label>
      <label className="acc-field">
        <span>Passwort</span>
        <input type="password" name="password" autoComplete="new-password" minLength={8} required />
        <small>Mindestens 8 Zeichen.</small>
      </label>
      <label className="acc-field">
        <span>Passwort bestätigen</span>
        <input type="password" name="confirm" autoComplete="new-password" minLength={8} required />
      </label>
      <SubmitButton pendingText="Konto wird erstellt …">Konto erstellen</SubmitButton>
    </form>
  );
}
