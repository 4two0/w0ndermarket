"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";

type Props = {
  page: number;
  totalPages: number;
  basePath: string;
  params: Record<string, string>;
};

function href(basePath: string, params: Record<string, string>, page: number): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
  if (page > 1) sp.set("page", String(page));
  const qs = sp.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export default function Pagination({ page, totalPages, basePath, params }: Props) {
  const t = useT("admin");
  if (totalPages <= 1) return null;
  return (
    <nav className="a-pager" aria-label={t("pager.aria")}>
      {page > 1 ? (
        <Link className="a-btn a-btn-sm" href={href(basePath, params, page - 1)}>{t("pager.prev")}</Link>
      ) : (
        <span className="a-btn a-btn-sm is-disabled" aria-disabled="true">{t("pager.prev")}</span>
      )}
      <span className="a-pager-info">{t("pager.info", { page, total: totalPages })}</span>
      {page < totalPages ? (
        <Link className="a-btn a-btn-sm" href={href(basePath, params, page + 1)}>{t("pager.next")}</Link>
      ) : (
        <span className="a-btn a-btn-sm is-disabled" aria-disabled="true">{t("pager.next")}</span>
      )}
    </nav>
  );
}
