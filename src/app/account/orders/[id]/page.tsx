import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatDateTime, formatEUR } from "@/lib/format";
import CopyKey from "@/components/account/CopyKey";
import StatusPill from "@/components/account/StatusPill";
import { shortId } from "@/components/account/OrderList";
import { durationLabel } from "@/lib/durations";

export const metadata: Metadata = { title: "Bestelldetails – w0nder.Market" };
export const dynamic = "force-dynamic";

export default async function OrderDetailPage({ params }: { params: { id: string } }) {
  const user = await requireUser(`/account/orders/${params.id}`);

  const order = await db.order.findUnique({
    where: { id: params.id },
    include: {
      items: {
        orderBy: { id: "asc" },
        include: { key: { select: { value: true } } },
      },
    },
  });

  if (!order || order.userId !== user.id) notFound();

  const refunded = order.status === "REFUNDED";

  return (
    <>
      <Link href="/account/orders" className="acc-back">
        ← Alle Bestellungen
      </Link>
      <div className="acc-head acc-head-row">
        <div>
          <h1 className="chrome">Bestellung {shortId(order.id)}</h1>
          <p className="acc-muted">{formatDateTime(order.createdAt)}</p>
        </div>
        <StatusPill status={order.status} />
      </div>

      {refunded && (
        <p className="acc-alert acc-alert-warn">
          Diese Bestellung wurde erstattet. Die gelieferten Keys sind daher nicht mehr einsehbar.
        </p>
      )}

      <section className="acc-card">
        <h2 className="acc-h2">Artikel</h2>
        <ul className="acc-items">
          {order.items.map((item, i) => (
            <li key={item.id} className="acc-item">
              <div className="acc-item-head">
                <span>
                  <span className="acc-muted">{i + 1}.</span> {item.title}{" "}
                  <span className="acc-duration">{durationLabel(item.duration)}</span>
                </span>
                <span className="acc-amount">{formatEUR(item.unitCents)}</span>
              </div>
              {refunded ? (
                <div className="acc-key acc-key-hidden">
                  <code>••••••••••••</code>
                </div>
              ) : item.key ? (
                <CopyKey value={item.key.value} />
              ) : (
                <p className="acc-muted acc-small">
                  Key wird noch zugestellt. Bei Fragen wende dich bitte an den Support.
                </p>
              )}
            </li>
          ))}
        </ul>
        <div className="acc-total">
          <span className="acc-muted">Gesamt</span>
          <b>{formatEUR(order.totalCents)}</b>
        </div>
        <p className="acc-muted acc-small">Rechnungs-E-Mail: {order.email}</p>
      </section>
    </>
  );
}
