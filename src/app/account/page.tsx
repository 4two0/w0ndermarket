import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getFormat, getT } from "@/lib/i18n/server";
import OrderList from "@/components/account/OrderList";

export const dynamic = "force-dynamic";

export default async function AccountOverviewPage() {
  const user = await requireUser("/account");

  const [orderCount, paidSum, keyCount, latest, t, tc, fmt] = await Promise.all([
    db.order.count({ where: { userId: user.id } }),
    db.order.aggregate({ where: { userId: user.id, status: "PAID" }, _sum: { totalCents: true } }),
    db.licenseKey.count({ where: { orderItem: { order: { userId: user.id, status: "PAID" } } } }),
    db.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, createdAt: true, totalCents: true, status: true, _count: { select: { items: true } } },
    }),
    getT("account"),
    getT("common"),
    getFormat(),
  ]);

  return (
    <>
      <div className="acc-head">
        <h1 className="chrome">{user.name ? t("overview.helloName", { name: user.name }) : t("overview.hello")}</h1>
        <p className="acc-muted">{t("overview.intro")}</p>
      </div>

      <section className="acc-card acc-status">
        {user.customerSince ? (
          <>
            <span className="acc-badge">{tc("customer")}</span>
            <div>
              <b>{t("overview.customerSince", { date: fmt.date(user.customerSince) })}</b>
              <p className="acc-muted">{t("overview.thanks")}</p>
            </div>
          </>
        ) : (
          <>
            <div>
              <b>{t("overview.notCustomer")}</b>
            </div>
            <Link href="/" className="btn-primary acc-btn-inline">
              {tc("toShop")}
            </Link>
          </>
        )}
      </section>

      <section className="acc-stats">
        <div className="acc-stat">
          <b>{fmt.number(orderCount)}</b>
          <span>{t("overview.statOrders")}</span>
        </div>
        <div className="acc-stat">
          <b>{fmt.eur(paidSum._sum.totalCents ?? 0)}</b>
          <span>{t("overview.statSpent")}</span>
        </div>
        <div className="acc-stat">
          <b>{fmt.number(keyCount)}</b>
          <span>{t("overview.statKeys")}</span>
        </div>
      </section>

      <section className="acc-card">
        <div className="acc-section-head">
          <h2>{t("overview.latest")}</h2>
          {orderCount > 0 && <Link href="/account/orders">{t("overview.viewAll")}</Link>}
        </div>
        {latest.length === 0 ? (
          <p className="acc-empty">{t("overview.noOrders")}</p>
        ) : (
          <OrderList orders={latest} />
        )}
      </section>
    </>
  );
}
