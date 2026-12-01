"use client";

import { useFormState, useFormStatus } from "react-dom";
import { toggleProductActive } from "@/lib/admin-actions";
import { useT } from "@/lib/i18n/client";

function ToggleButton({ active }: { active: boolean }) {
  const { pending } = useFormStatus();
  const t = useT("admin");
  return (
    <button
      type="submit"
      className={`a-switch${active ? " on" : ""}`}
      role="switch"
      aria-checked={active}
      disabled={pending}
      title={active ? t("toggle.titleActive") : t("toggle.titleInactive")}
    >
      <span className="a-switch-knob" />
      <span className="a-switch-label">{pending ? "…" : active ? t("common.active") : t("common.inactive")}</span>
    </button>
  );
}

export default function ActiveToggle({ id, active }: { id: string; active: boolean }) {
  const [state, formAction] = useFormState(toggleProductActive, null);
  return (
    <form action={formAction} className="a-inline">
      <input type="hidden" name="id" value={id} />
      <ToggleButton active={active} />
      {state && !state.ok ? <span className="a-err-inline">{state.message}</span> : null}
    </form>
  );
}
