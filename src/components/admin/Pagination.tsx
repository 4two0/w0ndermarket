import Link from "next/link";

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
  if (totalPages <= 1) return null;
  return (
    <nav className="a-pager" aria-label="Seiten">
      {page > 1 ? (
        <Link className="a-btn a-btn-sm" href={href(basePath, params, page - 1)}>← Zurück</Link>
      ) : (
        <span className="a-btn a-btn-sm is-disabled" aria-disabled="true">← Zurück</span>
      )}
      <span className="a-pager-info">Seite {page} von {totalPages}</span>
      {page < totalPages ? (
        <Link className="a-btn a-btn-sm" href={href(basePath, params, page + 1)}>Weiter →</Link>
      ) : (
        <span className="a-btn a-btn-sm is-disabled" aria-disabled="true">Weiter →</span>
      )}
    </nav>
  );
}
