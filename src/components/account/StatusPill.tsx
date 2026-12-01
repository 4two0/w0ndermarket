"use client";

import { useT } from "@/lib/i18n/client";

export default function StatusPill({ status }: { status: string }) {
  const t = useT("common");
  if (status === "REFUNDED") return <span className="acc-pill acc-pill-refunded">{t("orderStatus.REFUNDED")}</span>;
  if (status === "PAID") return <span className="acc-pill acc-pill-paid">{t("orderStatus.PAID")}</span>;
  return <span className="acc-pill">{status}</span>;
}
