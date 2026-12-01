import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import OrderList from "@/components/account/OrderList";

export const metadata: Metadata = { title: "Bestellungen – w0nder.Market" };
export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const user = await requireUser("/account/orders");

  const orders = await db.order.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true, totalCents: true, status: true, _count: { select: { items: true } } },
  });

  return (
    <>
      <div className="acc-head">
        <h1 className="chrome">Bestellungen</h1>
        <p className="acc-muted">Alle Bestellungen zu deinem Konto. Tippe auf eine Bestellung für Details und Keys.</p>
      </div>
      <section className="acc-card">
        {orders.length === 0 ? (
          <div className="acc-empty">
            <p>Du hast noch keine Bestellungen.</p>
            <Link href="/" className="btn-primary acc-btn-inline">
              Zum Shop
            </Link>
          </div>
        ) : (
          <OrderList orders={orders} />
        )}
      </section>
    </>
  );
}
