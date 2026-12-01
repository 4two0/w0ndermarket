import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDateTime, formatEUR } from "@/lib/format";
import Pagination from "@/components/admin/Pagination";
import { OrderStatusBadge } from "@/components/admin/StatusBadge";
import { firstParam, pageParam, shortId } from "@/components/admin/utils";

const PER_PAGE = 25;

type Props = { searchParams: Record<string, string | string[] | undefined> };

export default async function AdminOrders({ searchParams }: Props) {
  await requireAdmin();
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

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <h1 className="a-title">Bestellungen</h1>
          <p className="a-sub">
            <span className="a-num">{count}</span> {count === 1 ? "Bestellung" : "Bestellungen"}
            {status !== "REFUNDED" ? <> · Umsatz (bezahlt): <span className="a-num">{formatEUR(sums._sum.totalCents ?? 0)}</span></> : null}
          </p>
        </div>
      </header>

      <form className="a-filters" method="get" role="search">
        <input
          type="search"
          name="q"
          defaultValue={q}
          className="a-input"
          placeholder="E-Mail, Bestell-ID oder Stripe-Session-ID"
          aria-label="Bestellungen durchsuchen"
        />
        <select name="status" defaultValue={status} className="a-input a-select" aria-label="Status filtern">
          <option value="">Alle Status</option>
          <option value="PAID">Bezahlt</option>
          <option value="REFUNDED">Erstattet</option>
        </select>
        <button type="submit" className="a-btn a-btn-primary">Suchen</button>
        {q || status ? <Link href="/admin/orders" className="a-btn a-btn-ghost">Zurücksetzen</Link> : null}
      </form>

      <section className="a-card a-card-flush">
        {orders.length === 0 ? (
          <p className="a-empty">Keine Bestellungen gefunden.</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>Bestellung</th>
                  <th>Datum</th>
                  <th>E-Mail</th>
                  <th className="r">Artikel</th>
                  <th className="r">Summe</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td><Link href={`/admin/orders/${o.id}`} className="a-link a-mono">{shortId(o.id)}</Link></td>
                    <td className="a-nowrap a-num">{formatDateTime(o.createdAt)}</td>
                    <td className="a-ellipsis">
                      {o.email}
                      {o.userId ? <small className="a-muted"> · Konto</small> : <small className="a-muted"> · Gast</small>}
                    </td>
                    <td className="r a-num">{o._count.items}</td>
                    <td className="r a-num a-nowrap">{formatEUR(o.totalCents)}</td>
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
