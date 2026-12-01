import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatEUR } from "@/lib/format";
import ActiveToggle from "@/components/admin/ActiveToggle";
import { firstParam } from "@/components/admin/utils";

type Props = { searchParams: Record<string, string | string[] | undefined> };

export default async function AdminProducts({ searchParams }: Props) {
  await requireAdmin();
  const deleted = firstParam(searchParams.deleted) === "1";

  const [products, availGroups] = await Promise.all([
    db.product.findMany({ orderBy: [{ sortOrder: "asc" }, { title: "asc" }], include: { _count: { select: { orderItems: true } } } }),
    db.licenseKey.groupBy({ by: ["productId"], where: { orderItemId: null }, _count: { _all: true } }),
  ]);
  const avail = new Map(availGroups.map((g) => [g.productId, g._count._all]));

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <h1 className="a-title">Produkte</h1>
          <p className="a-sub">{products.length} Produkte · {products.filter((p) => p.active).length} aktiv</p>
        </div>
        <Link href="/admin/products/new" className="a-btn a-btn-primary">+ Neues Produkt</Link>
      </header>

      {deleted ? <p className="a-msg a-msg-ok" role="status">Produkt gelöscht.</p> : null}

      <section className="a-card a-card-flush">
        {products.length === 0 ? (
          <p className="a-empty">Noch keine Produkte angelegt.</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>Produkt</th>
                  <th>Kategorie</th>
                  <th className="r">Preis</th>
                  <th className="r">Verfügbar</th>
                  <th className="r">Verkauft</th>
                  <th>Status</th>
                  <th className="r">Sortierung</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const a = avail.get(p.id) ?? 0;
                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="a-prod">
                          <span className="a-swatch" style={{ background: p.color }} aria-hidden="true" />
                          <span className="a-list-main">
                            <Link href={`/admin/products/${encodeURIComponent(p.id)}`} className="a-link"><b>{p.title}</b></Link>
                            <small className="a-mono">{p.id}{p.badge ? ` · ${p.badge}` : ""}</small>
                          </span>
                        </div>
                      </td>
                      <td className="a-nowrap">{p.category}</td>
                      <td className="r a-num a-nowrap">{formatEUR(p.priceCents)}</td>
                      <td className="r">
                        <Link href={`/admin/keys/${encodeURIComponent(p.id)}`} className={`a-num a-stock${a === 0 ? " bad" : a < 3 ? " warn" : ""}`}>{a}</Link>
                      </td>
                      <td className="r a-num">{p._count.orderItems}</td>
                      <td><ActiveToggle id={p.id} active={p.active} /></td>
                      <td className="r a-num">{p.sortOrder}</td>
                      <td className="r"><Link href={`/admin/products/${encodeURIComponent(p.id)}`} className="a-btn a-btn-sm">Bearbeiten</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
