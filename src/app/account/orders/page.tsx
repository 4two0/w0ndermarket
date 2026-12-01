import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import OrderList from "@/components/account/OrderList";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("account.orders.metaTitle") }) };
}

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const user = await requireUser("/account/orders");

  const [orders, t, tc] = await Promise.all([
    db.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, createdAt: true, totalCents: true, status: true, _count: { select: { items: true } } },
    }),
    getT("account"),
    getT("common"),
  ]);

  return (
    <>
      <div className="acc-head">
        <h1 className="chrome">{t("orders.title")}</h1>
        <p className="acc-muted">{t("orders.intro")}</p>
      </div>
      <section className="acc-card">
        {orders.length === 0 ? (
          <div className="acc-empty">
            <p>{t("overview.noOrders")}</p>
            <Link href="/" className="btn-primary acc-btn-inline">
              {tc("toShop")}
            </Link>
          </div>
        ) : (
          <OrderList orders={orders} />
        )}
      </section>
    </>
  );
}
