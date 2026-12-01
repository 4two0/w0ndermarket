import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDateTime, formatEUR } from "@/lib/format";
import { setOrderStatus } from "@/lib/admin-actions";
import ConfirmAction from "@/components/admin/ConfirmAction";
import { OrderStatusBadge } from "@/components/admin/StatusBadge";
import { safeDecode } from "@/components/admin/utils";
import { durationLabel } from "@/lib/durations";

type Props = { params: { id: string } };

export default async function OrderDetail({ params }: Props) {
  await requireAdmin();
  const order = await db.order.findUnique({
    where: { id: safeDecode(params.id) },
    include: {
      user: { select: { id: true, email: true, name: true, banned: true } },
      items: {
        orderBy: { id: "asc" },
        include: { key: { select: { value: true, deliveredAt: true } } },
      },
    },
  });
  if (!order) notFound();

  const missing = order.items.filter((i) => !i.key).length;

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <Link href="/admin/orders" className="a-back">← Bestellungen</Link>
          <h1 className="a-title">Bestellung <span className="a-mono">{order.id}</span></h1>
          <p className="a-sub">{formatDateTime(order.createdAt)}</p>
        </div>
        <OrderStatusBadge status={order.status} />
      </header>

      <div className="a-cols">
        <section className="a-card">
          <div className="a-card-head"><h2>Details</h2></div>
          <dl className="a-dl">
            <dt>Kunden-E-Mail</dt>
            <dd><a href={`mailto:${order.email}`} className="a-link">{order.email}</a></dd>
            <dt>Benutzerkonto</dt>
            <dd>
              {order.user ? (
                <Link href={`/admin/users/${order.user.id}`} className="a-link">
                  {order.user.name ? `${order.user.name} · ` : ""}{order.user.email}
                  {order.user.banned ? " (gesperrt)" : ""}
                </Link>
              ) : (
                <span className="a-muted">Gastbestellung</span>
              )}
            </dd>
            <dt>Stripe-Session</dt>
            <dd><code className="a-key">{order.stripeSessionId}</code></dd>
            <dt>Summe</dt>
            <dd className="a-num"><b>{formatEUR(order.totalCents)}</b></dd>
            <dt>Status</dt>
            <dd><OrderStatusBadge status={order.status} /></dd>
          </dl>
        </section>

        <section className="a-card">
          <div className="a-card-head"><h2>Status ändern</h2></div>
          {order.status === "PAID" ? (
            <>
              <p className="a-sub">
                Markiert die Bestellung als erstattet. Die Erstattung selbst muss im Stripe-Dashboard ausgelöst werden;
                ausgelieferte Keys bleiben der Bestellung zugeordnet.
              </p>
              <ConfirmAction
                action={setOrderStatus}
                fields={{ id: order.id, status: "REFUNDED" }}
                label="Als erstattet markieren"
                question="Bestellung wirklich als erstattet markieren?"
                confirmLabel="Ja, erstattet"
                pendingText="Wird gespeichert …"
                variant="danger"
              />
            </>
          ) : (
            <>
              <p className="a-sub">Diese Bestellung ist als erstattet markiert und zählt nicht zum Umsatz.</p>
              <ConfirmAction
                action={setOrderStatus}
                fields={{ id: order.id, status: "PAID" }}
                label="Wieder als bezahlt markieren"
                question="Bestellung wieder als bezahlt markieren?"
                confirmLabel="Ja, bezahlt"
                pendingText="Wird gespeichert …"
              />
            </>
          )}
        </section>
      </div>

      <section className="a-card a-card-flush">
        <div className="a-card-head a-pad">
          <h2>Artikel <span className="a-count a-num">{order.items.length}</span></h2>
          {missing > 0 ? <span className="a-badge a-badge-warn">⚠ {missing} ohne Key</span> : null}
        </div>
        <div className="a-table-wrap">
          <table className="a-table">
            <thead>
              <tr>
                <th>Artikel</th>
                <th>Laufzeit</th>
                <th>Gelieferter Key</th>
                <th>Geliefert am</th>
                <th className="r">Preis</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((i) => (
                <tr key={i.id}>
                  <td>
                    <Link href={`/admin/products/${encodeURIComponent(i.productId)}`} className="a-link"><b>{i.title}</b></Link>
                    <br />
                    <small className="a-mono a-muted">{i.productId}</small>
                  </td>
                  <td className="a-nowrap"><span className="a-badge a-badge-accent">{durationLabel(i.duration)}</span></td>
                  <td>{i.key ? <code className="a-key">{i.key.value}</code> : <span className="a-badge a-badge-warn">⚠ Kein Key zugewiesen</span>}</td>
                  <td className="a-nowrap a-num">{i.key?.deliveredAt ? formatDateTime(i.key.deliveredAt) : "–"}</td>
                  <td className="r a-num a-nowrap">{formatEUR(i.unitCents)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4} className="r"><b>Gesamt</b></td>
                <td className="r a-num a-nowrap"><b>{formatEUR(order.totalCents)}</b></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
