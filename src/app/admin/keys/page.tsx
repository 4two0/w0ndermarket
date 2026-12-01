import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { sortByDuration } from "@/lib/durations";
import { getDurationLabel, getT } from "@/lib/i18n/server";

const num = (chunks: string) => <span className="a-num">{chunks}</span>;

export default async function AdminKeys() {
  await requirePermission("keys");
  const [t, durationLabel] = await Promise.all([getT("admin"), getDurationLabel()]);
  const [products, availGroups, deliveredGroups] = await Promise.all([
    db.product.findMany({
      orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
      select: { id: true, title: true, category: true, color: true, active: true, variants: { select: { id: true, duration: true, active: true } } },
    }),
    db.licenseKey.groupBy({ by: ["variantId"], where: { orderItemId: null }, _count: { _all: true } }),
    db.licenseKey.groupBy({ by: ["variantId"], where: { orderItemId: { not: null } }, _count: { _all: true } }),
  ]);
  const availByVariant = new Map(availGroups.map((g) => [g.variantId, g._count._all]));
  const deliveredByVariant = new Map(deliveredGroups.map((g) => [g.variantId, g._count._all]));
  const sumFor = (ids: string[], m: Map<string, number>) => ids.reduce((s, id) => s + (m.get(id) ?? 0), 0);
  const avail = new Map(products.map((p) => [p.id, sumFor(p.variants.map((v) => v.id), availByVariant)]));
  const delivered = new Map(products.map((p) => [p.id, sumFor(p.variants.map((v) => v.id), deliveredByVariant)]));
  const totalAvail = availGroups.reduce((s, g) => s + g._count._all, 0);
  const totalDelivered = deliveredGroups.reduce((s, g) => s + g._count._all, 0);

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <h1 className="a-title">{t("keys.title")}</h1>
          <p className="a-sub">{t.rich("keys.sub", { num }, { available: totalAvail, delivered: totalDelivered })}</p>
        </div>
      </header>

      <section className="a-card a-card-flush">
        {products.length === 0 ? (
          <p className="a-empty">{t("common.noProducts")}</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>{t("table.product")}</th>
                  <th>{t("table.category")}</th>
                  <th>{t("keys.perDuration")}</th>
                  <th className="r">{t("table.available")}</th>
                  <th className="r">{t("table.delivered")}</th>
                  <th>{t("table.status")}</th>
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
                            <Link href={`/admin/keys/${encodeURIComponent(p.id)}`} className="a-link"><b>{p.title}</b></Link>
                            <small className="a-mono">{p.id}</small>
                          </span>
                        </div>
                      </td>
                      <td className="a-nowrap">{p.category}</td>
                      <td>
                        {p.variants.length === 0 ? (
                          <span className="a-muted">–</span>
                        ) : (
                          <span className="a-dur-list">
                            {sortByDuration(p.variants).map((v) => {
                              const n = availByVariant.get(v.id) ?? 0;
                              const cls = !v.active ? " off" : n === 0 ? " bad" : n < 3 ? " warn" : "";
                              return (
                                <span key={v.id} className={`a-dur-chip${cls}`} title={v.active ? undefined : t("common.inactiveLower")}>
                                  {durationLabel(v.duration)} <b>{n}</b>
                                </span>
                              );
                            })}
                          </span>
                        )}
                      </td>
                      <td className="r"><span className={`a-num a-stock${a === 0 ? " bad" : a < 3 ? " warn" : ""}`}>{a}</span></td>
                      <td className="r a-num">{delivered.get(p.id) ?? 0}</td>
                      <td>{p.active ? <span className="a-badge a-badge-good">{t("common.active")}</span> : <span className="a-badge">{t("common.inactive")}</span>}</td>
                      <td className="r"><Link href={`/admin/keys/${encodeURIComponent(p.id)}`} className="a-btn a-btn-sm">{t("common.manageKeys")}</Link></td>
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
