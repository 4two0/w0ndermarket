import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { getFormat, getT } from "@/lib/i18n/server";
import Pagination from "@/components/admin/Pagination";
import ReviewActions from "@/components/admin/ReviewActions";
import { firstParam, pageParam } from "@/components/admin/utils";

const PER_PAGE = 25;
const num = (chunks: string) => <span className="a-num">{chunks}</span>;

function stars(rating: number): string {
  const r = Math.max(0, Math.min(5, rating));
  return "★".repeat(r) + "☆".repeat(5 - r);
}

type Props = { searchParams: Record<string, string | string[] | undefined> };

export default async function AdminReviews({ searchParams }: Props) {
  await requirePermission("reviews");
  const [tx, fmt] = await Promise.all([getT("adminx"), getFormat()]);

  const filterRaw = firstParam(searchParams.filter);
  const filter = filterRaw === "pending" || filterRaw === "approved" ? filterRaw : "";

  const where: Prisma.ReviewWhereInput = {};
  if (filter === "pending") where.approved = false;
  if (filter === "approved") where.approved = true;

  const count = await db.review.count({ where });
  const totalPages = Math.max(1, Math.ceil(count / PER_PAGE));
  const page = Math.min(pageParam(searchParams.page), totalPages);

  const reviews = await db.review.findMany({
    where,
    orderBy: [{ approved: "asc" }, { createdAt: "desc" }],
    skip: (page - 1) * PER_PAGE,
    take: PER_PAGE,
    select: {
      id: true,
      rating: true,
      text: true,
      approved: true,
      createdAt: true,
      product: { select: { id: true, title: true } },
      user: { select: { email: true, name: true } },
    },
  });

  const filters: { key: string; label: string }[] = [
    { key: "", label: tx("reviews.filterAll") },
    { key: "pending", label: tx("reviews.filterPending") },
    { key: "approved", label: tx("reviews.filterApproved") },
  ];

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <h1 className="a-title">{tx("reviews.title")}</h1>
          <p className="a-sub">{tx.rich("reviews.found", { num }, { count })}</p>
        </div>
      </header>

      <nav className="a-filters" aria-label={tx("common.status")}>
        {filters.map((f) => (
          <Link
            key={f.key || "all"}
            href={f.key ? `/admin/reviews?filter=${f.key}` : "/admin/reviews"}
            className={`a-btn a-btn-sm${f.key === filter ? " a-btn-primary" : ""}`}
            aria-current={f.key === filter ? "page" : undefined}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      <section className="a-card a-card-flush">
        {reviews.length === 0 ? (
          <p className="a-empty">{tx("reviews.empty")}</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>{tx("reviews.product")}</th>
                  <th>{tx("reviews.author")}</th>
                  <th>{tx("reviews.rating")}</th>
                  <th>{tx("reviews.text")}</th>
                  <th>{tx("reviews.date")}</th>
                  <th>{tx("common.status")}</th>
                  <th>{tx("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {reviews.map((r) => (
                  <tr key={r.id}>
                    <td className="a-ellipsis">
                      <Link href={`/admin/products/${encodeURIComponent(r.product.id)}`} className="a-link">{r.product.title}</Link>
                    </td>
                    <td className="a-ellipsis">{r.user.name ?? r.user.email}</td>
                    <td className="a-nowrap" aria-label={`${r.rating}/5`} title={`${r.rating}/5`}>{stars(r.rating)}</td>
                    <td style={{ whiteSpace: "pre-wrap", maxWidth: "28rem" }}>{r.text || <span className="a-muted">{tx("reviews.noText")}</span>}</td>
                    <td className="a-nowrap a-num">{fmt.date(r.createdAt)}</td>
                    <td>
                      {r.approved
                        ? <span className="a-badge a-badge-good">{tx("reviews.statusApproved")}</span>
                        : <span className="a-badge a-badge-warn">{tx("reviews.statusPending")}</span>}
                    </td>
                    <td><ReviewActions id={r.id} approved={r.approved} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Pagination page={page} totalPages={totalPages} basePath="/admin/reviews" params={{ filter }} />
    </div>
  );
}
