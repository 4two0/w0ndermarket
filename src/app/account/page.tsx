import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatDate, formatEUR } from "@/lib/format";
import OrderList from "@/components/account/OrderList";

export const dynamic = "force-dynamic";

export default async function AccountOverviewPage() {
  const user = await requireUser("/account");

  const [orderCount, paidSum, keyCount, latest] = await Promise.all([
    db.order.count({ where: { userId: user.id } }),
    db.order.aggregate({ where: { userId: user.id, status: "PAID" }, _sum: { totalCents: true } }),
    db.licenseKey.count({ where: { orderItem: { order: { userId: user.id, status: "PAID" } } } }),
    db.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, createdAt: true, totalCents: true, status: true, _count: { select: { items: true } } },
    }),
  ]);

  return (
    <>
      <div className="acc-head">
        <h1 className="chrome">Hallo{user.name ? `, ${user.name}` : ""}!</h1>
        <p className="acc-muted">Hier findest du deinen Status, deine Bestellungen und gelieferten Keys.</p>
      </div>

      <section className="acc-card acc-status">
        {user.customerSince ? (
          <>
            <span className="acc-badge">Customer</span>
            <div>
              <b>Customer seit {formatDate(user.customerSince)}</b>
              <p className="acc-muted">Danke, dass du bei w0nder.Market einkaufst.</p>
            </div>
          </>
        ) : (
          <>
            <div>
              <b>Noch kein Customer – mit deinem ersten Kauf wirst du automatisch Customer.</b>
            </div>
            <Link href="/" className="btn-primary acc-btn-inline">
              Zum Shop
            </Link>
          </>
        )}
      </section>

      <section className="acc-stats">
        <div className="acc-stat">
          <b>{orderCount}</b>
          <span>Bestellungen</span>
        </div>
        <div className="acc-stat">
          <b>{formatEUR(paidSum._sum.totalCents ?? 0)}</b>
          <span>Ausgegeben</span>
        </div>
        <div className="acc-stat">
          <b>{keyCount}</b>
          <span>Gelieferte Keys</span>
        </div>
      </section>

      <section className="acc-card">
        <div className="acc-section-head">
          <h2>Letzte Bestellungen</h2>
          {orderCount > 0 && <Link href="/account/orders">Alle ansehen →</Link>}
        </div>
        {latest.length === 0 ? (
          <p className="acc-empty">Du hast noch keine Bestellungen.</p>
        ) : (
          <OrderList orders={latest} />
        )}
      </section>
    </>
  );
}
