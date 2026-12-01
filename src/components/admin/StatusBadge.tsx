"use client";

import { useT } from "@/lib/i18n/client";

export function OrderStatusBadge({ status }: { status: string }) {
  const t = useT("admin");
  if (status === "REFUNDED") return <span className="a-badge a-badge-warn">{t("common.refundedBadge")}</span>;
  return <span className="a-badge a-badge-good">{t("common.paidBadge")}</span>;
}

export function RoleBadge({ role }: { role: string }) {
  const t = useT("admin");
  return role === "ADMIN" ? (
    <span className="a-badge a-badge-accent">{t("common.roleAdmin")}</span>
  ) : (
    <span className="a-badge">{t("common.roleUser")}</span>
  );
}
