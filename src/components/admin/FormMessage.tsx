import type { ActionState } from "@/lib/admin-actions";

export default function FormMessage({ state }: { state: ActionState }) {
  if (!state) return null;
  return (
    <p className={`a-msg ${state.ok ? "a-msg-ok" : "a-msg-err"}`} role={state.ok ? "status" : "alert"}>
      {state.message}
    </p>
  );
}
