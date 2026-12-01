import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { getDurationLabel, getFormat, getT } from "@/lib/i18n/server";
import ActiveToggle from "@/components/admin/ActiveToggle";
import { firstParam, priceRange } from "@/components/admin/utils";
import { sortByDuration } from "@/lib/durations";

type Props = { searchParams: Record<string, string | string[] | undefined> };

export default async function AdminProducts({ searchParams }: Props) {
  await requirePermission("products");
  const [t, fmt, durationLabel] = await Promise.all([getT("admin"), getFormat(), getDurationLabel()]);
  const deleted = firstParam(searchParams.deleted) === "1";

  const [products, availGroups] = await Promise.all([
    db.product.findMany({
      orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
      include: {
        _count: { select: { orderItems: true } },
        variants: { select: { duration: true, priceCents: true, active: true } },
      },
    }),
    db.licenseKey.groupBy({ by: ["productId"], where: { orderItemId: null }, _count: { _all: true } }),
  ]);
  const avail = new Map(availGroups.map((g) => [g.productId, g._count._all]));

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <h1 className="a-title">{t("products.title")}</h1>
          <p className="a-sub">
            {t("products.sub", { count: products.length, active: products.filter((p) => p.active).length })}
          </p>
        </div>
        <Link href="/admin/products/new" className="a-btn a-btn-primary">{t("products.newButton")}</Link>
      </header>

      {deleted ? <p className="a-msg a-msg-ok" role="status">{t("products.deleted")}</p> : null}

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
                  <th>{t("table.durations")}</th>
                  <th className="r">{t("table.price")}</th>
                  <th className="r">{t("table.available")}</th>
                  <th className="r">{t("table.sold")}</th>
                  <th>{t("table.status")}</th>
                  <th className="r">{t("table.sortOrder")}</th>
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
                      <td>
                        {p.variants.length === 0 ? (
                          <span className="a-badge a-badge-warn">{t("products.noDuration")}</span>
                        ) : (
                          <span className="a-dur-list">
                            {sortByDuration(p.variants).map((v) => (
                              <span key={v.duration} className={`a-dur-chip${v.active ? "" : " off"}`} title={v.active ? undefined : t("common.inactiveLower")}>
                                {durationLabel(v.duration)}
                              </span>
                            ))}
                          </span>
                        )}
                      </td>
                      <td className="r a-num a-nowrap">{priceRange(p.variants, fmt.eur)}</td>
                      <td className="r">
                        <Link href={`/admin/keys/${encodeURIComponent(p.id)}`} className={`a-num a-stock${a === 0 ? " bad" : a < 3 ? " warn" : ""}`}>{a}</Link>
                      </td>
                      <td className="r a-num">{p._count.orderItems}</td>
                      <td><ActiveToggle id={p.id} active={p.active} /></td>
                      <td className="r a-num">{p.sortOrder}</td>
                      <td className="r"><Link href={`/admin/products/${encodeURIComponent(p.id)}`} className="a-btn a-btn-sm">{t("common.edit")}</Link></td>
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
