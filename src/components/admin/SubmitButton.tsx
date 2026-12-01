"use client";

import { useFormStatus } from "react-dom";
import { useT } from "@/lib/i18n/client";

type Props = {
  children: React.ReactNode;
  pendingText?: string;
  className?: string;
  disabled?: boolean;
};

export default function SubmitButton({ children, pendingText, className = "a-btn", disabled }: Props) {
  const { pending } = useFormStatus();
  const t = useT("admin");
  return (
    <button type="submit" className={className} disabled={pending || disabled} aria-busy={pending}>
      {pending ? pendingText ?? t("submit.pending") : children}
    </button>
  );
}
