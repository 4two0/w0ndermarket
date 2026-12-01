import type { FormState } from "@/lib/auth-actions";

export default function FormMessage({ state }: { state: FormState }) {
  if (state.error) {
    return (
      <p className="acc-alert acc-alert-error" role="alert">
        {state.error}
      </p>
    );
  }
  if (state.ok && state.message) {
    return (
      <p className="acc-alert acc-alert-ok" role="status">
        {state.message}
      </p>
    );
  }
  return null;
}
