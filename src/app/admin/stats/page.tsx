import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { getInt, SETTING_KEYS } from "@/lib/settings";
import { getDurationLabel, getFormat, getIntlTag, getT } from "@/lib/i18n/server";
import RevenueChart from "@/components/admin/RevenueChart";
import { berlinDayKey, lastBerlinDays } from "@/components/admin/utils";
import { compareDurations } from "@/lib/durations";

const DAY = 24 * 3600 * 1000;

export default async function AdminStats() {
  await requirePermission("stats");
  const [tx, fmt, durationLabel, intlTag, lowThreshold] = await Promise.all([
    getT("adminx"),
    getFormat(),
    getDurationLabel(),
    getIntlTag(),
    getInt(SETTING_KEYS.lowStockThreshold, 3),
  ]);

  const now = new Date();
  const since30 = new Date(now.getTime() - 30 * DAY);

  const [total, last30, recentPaid, customers, liabilities, topGroups, variants, availGroups, coupons] = await Promise.all([
    db.order.aggregate({ where: { status: "PAID" }, _sum: { totalCents: true } }),
    db.order.aggregate({ where: { status: "PAID", createdAt: { gte: since30 } }, _sum: { totalCents: true }, _count: true }),
    db.order.findMany({ where: { status: "PAID", createdAt: { gte: since30 } }, select: { createdAt: true, totalCents: true } }),
    db.user.count({ where: { customerSince: { not: null } } }),
    db.user.aggregate({ _sum: { balanceCents: true } }),
    db.orderItem.groupBy({
      by: ["productId"],
      where: { order: { status: "PAID" } },
      _sum: { unitCents: true },
      _count: { _all: true },
      orderBy: { _sum: { unitCents: "desc" } },
      take: 10,
    }),
    db.productVariant.findMany({
      where: { active: true, product: { active: true } },
      select: { id: true, duration: true, product: { select: { id: true, title: true, category: true, sortOrder: true } } },
    }),
    db.licenseKey.groupBy({ by: ["variantId"], where: { orderItemId: null }, _count: { _all: true } }),
    db.coupon.findMany({ where: { usedCount: { gt: 0 } }, orderBy: { usedCount: "desc" }, take: 10 }),
  ]);

  // Umsatzverlauf (30 Tage).
  const dayKeys = lastBerlinDays(30, now);
  const todayKey = berlinDayKey(now);
  const buckets = new Map<string, number>(dayKeys.map((k) => [k, 0]));
  for (const o of recentPaid) {
    const k = berlinDayKey(o.createdAt);
    if (buckets.has(k)) buckets.set(k, (buckets.get(k) ?? 0) + o.totalCents);
  }
  const days = dayKeys.map((key) => ({ key, cents: buckets.get(key) ?? 0 }));

  // Topseller: Produkttitel nachladen.
  const topIds = topGroups.map((g) => g.productId);
  const topProducts = topIds.length
    ? await db.product.findMany({ where: { id: { in: topIds } }, select: { id: true, title: true } })
    : [];
  const titleById = new Map(topProducts.map((p) => [p.id, p.title]));
  const top = topGroups.map((g) => ({
    id: g.productId,
    title: titleById.get(g.productId) ?? g.productId,
    revenue: g._sum.unitCents ?? 0,
    units: g._count._all,
  }));

  // Niedriger Lagerbestand (pro aktiver Variante).
  const availMap = new Map(availGroups.map((g) => [g.variantId, g._count._all]));
  const lowStock = variants
    .map((v) => ({
      id: v.id,
      productId: v.product.id,
      label: `${v.product.title} · ${durationLabel(v.duration)}`,
      sortOrder: v.product.sortOrder,
      duration: v.duration,
      available: availMap.get(v.id) ?? 0,
    }))
    .filter((v) => v.available < lowThreshold)
    .sort(
      (a, b) =>
        a.available - b.available ||
        a.sortOrder - b.sortOrder ||
        a.label.localeCompare(b.label, intlTag) ||
        compareDurations(a.duration, b.duration)
    );

  const kpis = [
    { label: tx("stats.revenueTotal"), value: fmt.eur(total._sum.totalCents ?? 0) },
    { label: tx("stats.revenue30"), value: fmt.eur(last30._sum.totalCents ?? 0) },
    { label: tx("stats.orders30"), value: fmt.number(last30._count) },
    { label: tx("stats.customers"), value: fmt.number(customers) },
    { label: tx("stats.liabilities"), value: fmt.eur(liabilities._sum.balanceCents ?? 0) },
  ];

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <h1 className="a-title">{tx("stats.title")}</h1>
          <p className="a-sub">{tx("stats.sub")}</p>
        </div>
      </header>

      <section className="a-kpis" aria-label={tx("stats.title")}>
        {kpis.map((k) => (
          <div key={k.label} className="a-kpi">
            <span className="a-kpi-label">{k.label}</span>
            <b className="a-kpi-value a-num">{k.value}</b>
          </div>
        ))}
      </section>

      <section className="a-card">
        <RevenueChart days={days} todayKey={todayKey} />
      </section>

      <div className="a-cols">
        <section className="a-card">
          <div className="a-card-head">
            <h2>{tx("stats.topProducts")}</h2>
          </div>
          <p className="a-sub">{tx("stats.topProductsSub")}</p>
          {top.length === 0 ? (
            <p className="a-empty">{tx("stats.noSales")}</p>
          ) : (
            <div className="a-table-wrap">
              <table className="a-table">
                <thead>
                  <tr>
                    <th>{tx("stats.topProducts")}</th>
                    <th className="r">{tx("stats.units")}</th>
                    <th className="r">{tx("stats.revenue")}</th>
                  </tr>
                </thead>
                <tbody>
                  {top.map((p) => (
                    <tr key={p.id}>
                      <td className="a-ellipsis"><Link href={`/admin/products/${encodeURIComponent(p.id)}`} className="a-link">{p.title}</Link></td>
                      <td className="r a-num">{fmt.number(p.units)}</td>
                      <td className="r a-num a-nowrap">{fmt.eur(p.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="a-card">
          <div className="a-card-head">
            <h2>{tx("stats.lowStock")}</h2>
          </div>
          {lowStock.length === 0 ? (
            <p className="a-empty">{tx("stats.allStocked")}</p>
          ) : (
            <ul className="a-list">
              {lowStock.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/keys/${encodeURIComponent(p.productId)}`} className="a-list-row">
                    <span className="a-list-main"><b>{p.label}</b></span>
                    <span className={`a-badge ${p.available === 0 ? "a-badge-bad" : "a-badge-warn"}`}>
                      {p.available === 0 ? tx("stats.soldOut") : tx("stats.availableCount", { count: p.available })}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="a-card">
        <div className="a-card-head">
          <h2>{tx("stats.couponUsage")}</h2>
        </div>
        <p className="a-sub">{tx("stats.couponUsageSub")}</p>
        {coupons.length === 0 ? (
          <p className="a-empty">{tx("stats.noCoupons")}</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>{tx("coupons.code")}</th>
                  <th className="r">{tx("coupons.used")}</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.id}>
                    <td><code className="a-mono"><b>{c.code}</b></code></td>
                    <td className="r a-num">{tx("stats.timesUsed", { count: c.usedCount })}</td>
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
