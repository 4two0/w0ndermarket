import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { deleteKey } from "@/lib/admin-actions";
import KeyBulkForm from "@/components/admin/KeyBulkForm";
import ConfirmAction from "@/components/admin/ConfirmAction";
import { safeDecode, shortId } from "@/components/admin/utils";
import { sortByDuration } from "@/lib/durations";
import { getDurationLabel, getFormat, getT } from "@/lib/i18n/server";

const num = (chunks: string) => <span className="a-num">{chunks}</span>;

type Props = { params: { productId: string } };

export default async function ProductKeys({ params }: Props) {
  await requirePermission("keys");
  const [t, { dateTime: formatDateTime }, durationLabel] = await Promise.all([
    getT("admin"),
    getFormat(),
    getDurationLabel(),
  ]);
  const productId = safeDecode(params.productId);
  const product = await db.product.findUnique({
    where: { id: productId },
    select: { id: true, title: true, category: true, active: true, variants: { select: { id: true, duration: true, active: true } } },
  });
  if (!product) notFound();
  const variants = sortByDuration(product.variants);
  const byVariant = new Map(variants.map((v) => [v.id, v]));
  const durationRankOf = (variantId: string) => variants.findIndex((v) => v.id === variantId);

  const [availableRaw, delivered, availGroups, deliveredGroups] = await Promise.all([
    db.licenseKey.findMany({ where: { productId, orderItemId: null }, orderBy: { createdAt: "asc" }, select: { id: true, value: true, createdAt: true, variantId: true } }),
    db.licenseKey.findMany({
      where: { productId, orderItemId: { not: null } },
      orderBy: [{ deliveredAt: "desc" }, { createdAt: "desc" }],
      select: { id: true, value: true, deliveredAt: true, variantId: true, orderItem: { select: { orderId: true, order: { select: { email: true } } } } },
    }),
    db.licenseKey.groupBy({ by: ["variantId"], where: { productId, orderItemId: null }, _count: { _all: true } }),
    db.licenseKey.groupBy({ by: ["variantId"], where: { productId, orderItemId: { not: null } }, _count: { _all: true } }),
  ]);
  // Verfügbare Keys nach Laufzeit gruppiert anzeigen (innerhalb einer Laufzeit: älteste zuerst = Lieferreihenfolge).
  const available = [...availableRaw].sort((a, b) => durationRankOf(a.variantId) - durationRankOf(b.variantId));
  const availCount = new Map(availGroups.map((g) => [g.variantId, g._count._all]));
  const deliveredCount = new Map(deliveredGroups.map((g) => [g.variantId, g._count._all]));
  const variantName = (variantId: string) => durationLabel(byVariant.get(variantId)?.duration);

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <Link href="/admin/keys" className="a-back">{t("keys.back")}</Link>
          <h1 className="a-title">{product.title}</h1>
          <p className="a-sub">
            {t.rich(
              "keys.detailSub",
              { num },
              { category: product.category, available: available.length, delivered: delivered.length }
            )}
            {!product.active ? t("keys.productInactive") : ""}
          </p>
        </div>
        <Link href={`/admin/products/${encodeURIComponent(product.id)}`} className="a-btn">{t("keys.editProduct")}</Link>
      </header>

      <section className="a-card a-card-flush">
        <div className="a-card-head a-pad">
          <h2>{t("keys.stockByDuration")}</h2>
        </div>
        {variants.length === 0 ? (
          <p className="a-empty">{t("keys.noVariants")}</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>{t("table.duration")}</th>
                  <th className="r">{t("table.available")}</th>
                  <th className="r">{t("table.delivered")}</th>
                  <th>{t("table.status")}</th>
                </tr>
              </thead>
              <tbody>
                {variants.map((v) => {
                  const a = availCount.get(v.id) ?? 0;
                  return (
                    <tr key={v.id}>
                      <td><b>{durationLabel(v.duration)}</b></td>
                      <td className="r"><span className={`a-num a-stock${a === 0 ? " bad" : a < 3 ? " warn" : ""}`}>{a}</span></td>
                      <td className="r a-num">{deliveredCount.get(v.id) ?? 0}</td>
                      <td>{v.active ? <span className="a-badge a-badge-good">{t("common.active")}</span> : <span className="a-badge">{t("common.inactive")}</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {variants.length > 0 ? (
        <section className="a-card">
          <KeyBulkForm
            productId={product.id}
            variants={variants.map((v) => ({ id: v.id, label: durationLabel(v.duration), active: v.active }))}
          />
        </section>
      ) : null}

      <section className="a-card a-card-flush">
        <div className="a-card-head a-pad">
          <h2>{t("keys.availableKeys")} <span className="a-count a-num">{available.length}</span></h2>
        </div>
        {available.length === 0 ? (
          <p className="a-empty">{t("keys.noneAvailable")}</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>{t("table.key")}</th>
                  <th>{t("table.duration")}</th>
                  <th>{t("keys.added")}</th>
                  <th className="r">{t("keys.action")}</th>
                </tr>
              </thead>
              <tbody>
                {available.map((k) => (
                  <tr key={k.id}>
                    <td><code className="a-key">{k.value}</code></td>
                    <td className="a-nowrap"><span className="a-dur-chip">{variantName(k.variantId)}</span></td>
                    <td className="a-nowrap a-num">{formatDateTime(k.createdAt)}</td>
                    <td className="r">
                      <ConfirmAction
                        action={deleteKey}
                        fields={{ id: k.id }}
                        label={t("keys.delete")}
                        question={t("keys.deleteQuestion")}
                        confirmLabel={t("keys.yes")}
                        pendingText="…"
                        variant="danger"
                        size="sm"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="a-card a-card-flush">
        <div className="a-card-head a-pad">
          <h2>{t("keys.deliveredKeys")} <span className="a-count a-num">{delivered.length}</span></h2>
        </div>
        {delivered.length === 0 ? (
          <p className="a-empty">{t("keys.noneDelivered")}</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>{t("table.key")}</th>
                  <th>{t("table.duration")}</th>
                  <th>{t("table.delivered")}</th>
                  <th>{t("table.order")}</th>
                </tr>
              </thead>
              <tbody>
                {delivered.map((k) => (
                  <tr key={k.id}>
                    <td><code className="a-key">{k.value}</code></td>
                    <td className="a-nowrap"><span className="a-dur-chip">{variantName(k.variantId)}</span></td>
                    <td className="a-nowrap a-num">{k.deliveredAt ? formatDateTime(k.deliveredAt) : "–"}</td>
                    <td>
                      {k.orderItem ? (
                        <Link href={`/admin/orders/${k.orderItem.orderId}`} className="a-link">
                          <span className="a-mono">{shortId(k.orderItem.orderId)}</span>
                          <small className="a-muted"> · {k.orderItem.order.email}</small>
                        </Link>
                      ) : (
                        "–"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
