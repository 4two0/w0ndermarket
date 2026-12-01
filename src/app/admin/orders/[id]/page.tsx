import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { getDurationLabel, getFormat, getT } from "@/lib/i18n/server";
import { setOrderStatus, reissueMirageKeys } from "@/lib/admin-actions";
import ConfirmAction from "@/components/admin/ConfirmAction";
import { OrderStatusBadge } from "@/components/admin/StatusBadge";
import { safeDecode } from "@/components/admin/utils";

type Props = { params: { id: string } };

export default async function OrderDetail({ params }: Props) {
  await requirePermission("orders");
  const [t, { eur: formatEUR, dateTime: formatDateTime }, durationLabel] = await Promise.all([
    getT("admin"),
    getFormat(),
    getDurationLabel(),
  ]);
  const order = await db.order.findUnique({
    where: { id: safeDecode(params.id) },
    include: {
      user: { select: { id: true, email: true, name: true, banned: true } },
      items: {
        orderBy: { id: "asc" },
        include: {
          key: { select: { value: true, deliveredAt: true } },
          // [MIRAGE] Für den „Keys nachstellen"-Button: ist die Position Mirage-gebunden?
          variant: { select: { mirageTier: true, product: { select: { mirageProductRef: true } } } },
        },
      },
    },
  });
  if (!order) notFound();

  const missing = order.items.filter((i) => !i.key).length;
  // [MIRAGE] Offene Positionen, deren Key über Mirage ausgestellt werden kann.
  const mirageMissing = order.items.filter(
    (i) => !i.key && i.variant?.mirageTier && i.variant.product.mirageProductRef
  ).length;

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <Link href="/admin/orders" className="a-back">{t("order.back")}</Link>
          <h1 className="a-title">
            {t.rich("order.title", { id: (chunks) => <span className="a-mono">{chunks}</span> }, { id: order.id })}
          </h1>
          <p className="a-sub">{formatDateTime(order.createdAt)}</p>
        </div>
        <OrderStatusBadge status={order.status} />
      </header>

      <div className="a-cols">
        <section className="a-card">
          <div className="a-card-head"><h2>{t("order.details")}</h2></div>
          <dl className="a-dl">
            <dt>{t("order.customerEmail")}</dt>
            <dd><a href={`mailto:${order.email}`} className="a-link">{order.email}</a></dd>
            <dt>{t("order.userAccount")}</dt>
            <dd>
              {order.user ? (
                <Link href={`/admin/users/${order.user.id}`} className="a-link">
                  {order.user.name ? `${order.user.name} · ` : ""}{order.user.email}
                  {order.user.banned ? t("order.bannedSuffix") : ""}
                </Link>
              ) : (
                <span className="a-muted">{t("order.guestOrder")}</span>
              )}
            </dd>
            <dt>{t("order.stripeSession")}</dt>
            <dd><code className="a-key">{order.stripeSessionId}</code></dd>
            <dt>{t("table.total")}</dt>
            <dd className="a-num"><b>{formatEUR(order.totalCents)}</b></dd>
            <dt>{t("table.status")}</dt>
            <dd><OrderStatusBadge status={order.status} /></dd>
          </dl>
        </section>

        <section className="a-card">
          <div className="a-card-head"><h2>{t("order.changeStatus")}</h2></div>
          {order.status === "PAID" ? (
            <>
              <p className="a-sub">{t("order.refundInfo")}</p>
              <ConfirmAction
                action={setOrderStatus}
                fields={{ id: order.id, status: "REFUNDED" }}
                label={t("order.markRefunded")}
                question={t("order.refundQuestion")}
                confirmLabel={t("order.refundConfirm")}
                pendingText={t("common.saving")}
                variant="danger"
              />
            </>
          ) : (
            <>
              <p className="a-sub">{t("order.refundedInfo")}</p>
              <ConfirmAction
                action={setOrderStatus}
                fields={{ id: order.id, status: "PAID" }}
                label={t("order.markPaid")}
                question={t("order.paidQuestion")}
                confirmLabel={t("order.paidConfirm")}
                pendingText={t("common.saving")}
              />
            </>
          )}
        </section>
      </div>

      <section className="a-card a-card-flush">
        <div className="a-card-head a-pad">
          <h2>{t("order.items")} <span className="a-count a-num">{order.items.length}</span></h2>
          {missing > 0 ? <span className="a-badge a-badge-warn">{t("order.missingKeys", { count: missing })}</span> : null}
          {mirageMissing > 0 ? (
            <ConfirmAction
              action={reissueMirageKeys}
              fields={{ orderId: order.id }}
              label={t("order.mirageReissue")}
              question={t("order.mirageReissueQ", { count: mirageMissing })}
              confirmLabel={t("order.mirageReissueConfirm")}
              pendingText={t("common.saving")}
            />
          ) : null}
        </div>
        <div className="a-table-wrap">
          <table className="a-table">
            <thead>
              <tr>
                <th>{t("table.items")}</th>
                <th>{t("table.duration")}</th>
                <th>{t("order.deliveredKey")}</th>
                <th>{t("order.deliveredAt")}</th>
                <th className="r">{t("table.price")}</th>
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
                  <td>{i.key ? <code className="a-key">{i.key.value}</code> : <span className="a-badge a-badge-warn">{t("order.noKey")}</span>}</td>
                  <td className="a-nowrap a-num">{i.key?.deliveredAt ? formatDateTime(i.key.deliveredAt) : "–"}</td>
                  <td className="r a-num a-nowrap">{formatEUR(i.unitCents)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4} className="r"><b>{t("order.total")}</b></td>
                <td className="r a-num a-nowrap"><b>{formatEUR(order.totalCents)}</b></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
