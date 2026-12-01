"use client";

import { useFormState } from "react-dom";
import { loginAction, type FormState } from "@/lib/auth-actions";
import SubmitButton from "./SubmitButton";
import FormMessage from "./FormMessage";

const initial: FormState = {};

export default function LoginForm({ next }: { next: string }) {
  const [state, formAction] = useFormState(loginAction, initial);

  return (
    <form action={formAction} className="acc-form" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormMessage state={state} />
      <label className="acc-field">
        <span>E-Mail</span>
        <input type="email" name="email" autoComplete="email" required autoFocus />
      </label>
      <label className="acc-field">
        <span>Passwort</span>
        <input type="password" name="password" autoComplete="current-password" required />
      </label>
      <SubmitButton pendingText="Anmelden …">Anmelden</SubmitButton>
    </form>
  );
}
