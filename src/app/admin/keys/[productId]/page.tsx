import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { deleteKey } from "@/lib/admin-actions";
import KeyBulkForm from "@/components/admin/KeyBulkForm";
import ConfirmAction from "@/components/admin/ConfirmAction";
import { safeDecode, shortId } from "@/components/admin/utils";

type Props = { params: { productId: string } };

export default async function ProductKeys({ params }: Props) {
  await requireAdmin();
  const productId = safeDecode(params.productId);
  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true, title: true, category: true, active: true } });
  if (!product) notFound();

  const [available, delivered] = await Promise.all([
    db.licenseKey.findMany({ where: { productId, orderItemId: null }, orderBy: { createdAt: "asc" }, select: { id: true, value: true, createdAt: true } }),
    db.licenseKey.findMany({
      where: { productId, orderItemId: { not: null } },
      orderBy: [{ deliveredAt: "desc" }, { createdAt: "desc" }],
      select: { id: true, value: true, deliveredAt: true, orderItem: { select: { orderId: true, order: { select: { email: true } } } } },
    }),
  ]);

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

      <section className="a-card">
        <KeyBulkForm productId={product.id} />
      </section>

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
                  <th>Hinzugefügt</th>
                  <th className="r">Aktion</th>
                </tr>
              </thead>
              <tbody>
                {available.map((k) => (
                  <tr key={k.id}>
                    <td><code className="a-key">{k.value}</code></td>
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
                  <th>Ausgeliefert</th>
                  <th>Bestellung</th>
                </tr>
              </thead>
              <tbody>
                {delivered.map((k) => (
                  <tr key={k.id}>
                    <td><code className="a-key">{k.value}</code></td>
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
