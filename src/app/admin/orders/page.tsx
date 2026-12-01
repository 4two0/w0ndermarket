import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { getFormat, getT } from "@/lib/i18n/server";
import Pagination from "@/components/admin/Pagination";
import { OrderStatusBadge } from "@/components/admin/StatusBadge";
import { firstParam, pageParam, shortId } from "@/components/admin/utils";

const PER_PAGE = 25;

const num = (chunks: string) => <span className="a-num">{chunks}</span>;

type Props = { searchParams: Record<string, string | string[] | undefined> };

export default async function AdminOrders({ searchParams }: Props) {
  await requirePermission("orders");
  const [t, tc, fmt] = await Promise.all([getT("admin"), getT("common"), getFormat()]);
  const q = firstParam(searchParams.q).trim().slice(0, 200);
  const statusRaw = firstParam(searchParams.status);
  const status = statusRaw === "PAID" || statusRaw === "REFUNDED" ? statusRaw : "";

  const where: Prisma.OrderWhereInput = {};
  if (status) where.status = status;
  if (q) {
    where.OR = [
      { email: { contains: q.toLowerCase() } },
      { email: { contains: q } },
      { id: q },
      { stripeSessionId: { contains: q } },
    ];
  }

  const [count, sums] = await Promise.all([
    db.order.count({ where }),
    db.order.aggregate({ where: { ...where, status: status || "PAID" }, _sum: { totalCents: true } }),
  ]);
  const totalPages = Math.max(1, Math.ceil(count / PER_PAGE));
  const page = Math.min(pageParam(searchParams.page), totalPages);

  const orders = await db.order.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * PER_PAGE,
    take: PER_PAGE,
    select: {
      id: true,
      email: true,
      totalCents: true,
      status: true,
      createdAt: true,
      userId: true,
      _count: { select: { items: true } },
    },
  });

  const filterParams = { q, status };
  // Export-Links übernehmen die aktuellen Filter (Suche/Status).
  const exportQs = new URLSearchParams();
  if (q) exportQs.set("q", q);
  if (status) exportQs.set("status", status);
  const ordersHref = `/admin/orders/export${exportQs.toString() ? `?${exportQs}` : ""}`;
  const revenueQs = new URLSearchParams(exportQs);
  revenueQs.set("type", "revenue");
  const revenueHref = `/admin/orders/export?${revenueQs}`;

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <h1 className="a-title">{t("orders.title")}</h1>
          <p className="a-sub">
            {t.rich("orders.count", { num }, { count })}
            {status !== "REFUNDED" ? t.rich("orders.revenuePaid", { num }, { sum: fmt.eur(sums._sum.totalCents ?? 0) }) : null}
          </p>
        </div>
        <div className="a-head-actions">
          <a href={ordersHref} className="a-btn" download>{t("orders.exportOrders")}</a>
          <a href={revenueHref} className="a-btn" download>{t("orders.exportRevenue")}</a>
        </div>
      </header>

      <form className="a-filters" method="get" role="search">
        <input
          type="search"
          name="q"
          defaultValue={q}
          className="a-input"
          placeholder={t("orders.searchPlaceholder")}
          aria-label={t("orders.searchAria")}
        />
        <select name="status" defaultValue={status} className="a-input a-select" aria-label={t("orders.statusAria")}>
          <option value="">{t("orders.allStatus")}</option>
          <option value="PAID">{tc("orderStatus.PAID")}</option>
          <option value="REFUNDED">{tc("orderStatus.REFUNDED")}</option>
        </select>
        <button type="submit" className="a-btn a-btn-primary">{t("common.search")}</button>
        {q || status ? <Link href="/admin/orders" className="a-btn a-btn-ghost">{t("common.reset")}</Link> : null}
      </form>

      <section className="a-card a-card-flush">
        {orders.length === 0 ? (
          <p className="a-empty">{t("orders.empty")}</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>{t("table.order")}</th>
                  <th>{t("table.date")}</th>
                  <th>{t("table.email")}</th>
                  <th className="r">{t("table.items")}</th>
                  <th className="r">{t("table.total")}</th>
                  <th>{t("table.status")}</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td><Link href={`/admin/orders/${o.id}`} className="a-link a-mono">{shortId(o.id)}</Link></td>
                    <td className="a-nowrap a-num">{fmt.dateTime(o.createdAt)}</td>
                    <td className="a-ellipsis">
                      {o.email}
                      <small className="a-muted">{o.userId ? t("orders.withAccount") : t("orders.guest")}</small>
                    </td>
                    <td className="r a-num">{o._count.items}</td>
                    <td className="r a-num a-nowrap">{fmt.eur(o.totalCents)}</td>
                    <td><OrderStatusBadge status={o.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Pagination page={page} totalPages={totalPages} basePath="/admin/orders" params={filterParams} />
    </div>
  );
}
