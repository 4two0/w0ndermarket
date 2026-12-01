import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { deleteKey } from "@/lib/admin-actions";
import KeyBulkForm from "@/components/admin/KeyBulkForm";
import ConfirmAction from "@/components/admin/ConfirmAction";
import { safeDecode, shortId } from "@/components/admin/utils";
import { durationLabel, sortByDuration } from "@/lib/durations";

type Props = { params: { productId: string } };

export default async function ProductKeys({ params }: Props) {
  await requireAdmin();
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
          <Link href="/admin/keys" className="a-back">← Lagerbestand</Link>
          <h1 className="a-title">{product.title}</h1>
          <p className="a-sub">
            {product.category} · <span className="a-num">{available.length}</span> verfügbar · <span className="a-num">{delivered.length}</span> ausgeliefert
            {!product.active ? " · Produkt ist inaktiv" : ""}
          </p>
        </div>
        <Link href={`/admin/products/${encodeURIComponent(product.id)}`} className="a-btn">Produkt bearbeiten</Link>
      </header>

      <section className="a-card a-card-flush">
        <div className="a-card-head a-pad">
          <h2>Bestand je Laufzeit</h2>
        </div>
        {variants.length === 0 ? (
          <p className="a-empty">
            Dieses Produkt hat noch keine Laufzeit. Lege zuerst im Produkt mindestens eine Laufzeit mit Preis an.
          </p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>Laufzeit</th>
                  <th className="r">Verfügbar</th>
                  <th className="r">Ausgeliefert</th>
                  <th>Status</th>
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
                      <td>{v.active ? <span className="a-badge a-badge-good">Aktiv</span> : <span className="a-badge">Inaktiv</span>}</td>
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
          <h2>Verfügbare Keys <span className="a-count a-num">{available.length}</span></h2>
        </div>
        {available.length === 0 ? (
          <p className="a-empty">Keine Keys verfügbar – das Produkt kann aktuell nicht ausgeliefert werden.</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Laufzeit</th>
                  <th>Hinzugefügt</th>
                  <th className="r">Aktion</th>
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
                        label="Löschen"
                        question="Key löschen?"
                        confirmLabel="Ja"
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
          <h2>Ausgelieferte Keys <span className="a-count a-num">{delivered.length}</span></h2>
        </div>
        {delivered.length === 0 ? (
          <p className="a-empty">Noch keine Keys ausgeliefert.</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Laufzeit</th>
                  <th>Ausgeliefert</th>
                  <th>Bestellung</th>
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
