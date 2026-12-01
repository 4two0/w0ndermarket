import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDateTime, formatEUR } from "@/lib/format";
import RevenueChart from "@/components/admin/RevenueChart";
import { OrderStatusBadge } from "@/components/admin/StatusBadge";
import { berlinDayKey, lastBerlinDays } from "@/components/admin/utils";
import { compareDurations, durationLabel } from "@/lib/durations";

const DAY = 24 * 3600 * 1000;

export default async function AdminDashboard() {
  await requireAdmin();
  const now = new Date();
  const since30 = new Date(now.getTime() - 30 * DAY);
  const since15 = new Date(now.getTime() - 15 * DAY);

  const [total, last30, recentPaid, customers, usersTotal, variants, availGroups, latest] = await Promise.all([
    db.order.aggregate({ where: { status: "PAID" }, _sum: { totalCents: true } }),
    db.order.aggregate({ where: { status: "PAID", createdAt: { gte: since30 } }, _sum: { totalCents: true }, _count: true }),
    db.order.findMany({ where: { status: "PAID", createdAt: { gte: since15 } }, select: { createdAt: true, totalCents: true } }),
    db.user.count({ where: { customerSince: { not: null } } }),
    db.user.count(),
    // Niedriger Bestand wird pro aktiver Laufzeit (Variante) aktiver Produkte geprüft.
    db.productVariant.findMany({
      where: { active: true, product: { active: true } },
      select: { id: true, duration: true, product: { select: { id: true, title: true, category: true, sortOrder: true } } },
    }),
    db.licenseKey.groupBy({ by: ["variantId"], where: { orderItemId: null }, _count: { _all: true } }),
    db.order.findMany({ orderBy: { createdAt: "desc" }, take: 10, select: { id: true, email: true, totalCents: true, status: true, createdAt: true, _count: { select: { items: true } } } }),
  ]);

  const dayKeys = lastBerlinDays(14, now);
  const todayKey = berlinDayKey(now);
  const buckets = new Map<string, number>(dayKeys.map((k) => [k, 0]));
  for (const o of recentPaid) {
    const k = berlinDayKey(o.createdAt);
    if (buckets.has(k)) buckets.set(k, (buckets.get(k) ?? 0) + o.totalCents);
  }
  const days = dayKeys.map((key) => ({ key, cents: buckets.get(key) ?? 0 }));
  const todayCents = buckets.get(todayKey) ?? 0;

  const availMap = new Map(availGroups.map((g) => [g.variantId, g._count._all]));
  const lowStock = variants
    .map((v) => ({
      id: v.id,
      productId: v.product.id,
      label: `${v.product.title} · ${durationLabel(v.duration)}`,
      category: v.product.category,
      sortOrder: v.product.sortOrder,
      duration: v.duration,
      available: availMap.get(v.id) ?? 0,
    }))
    .filter((v) => v.available < 3)
    .sort(
      (a, b) =>
        a.available - b.available ||
        a.sortOrder - b.sortOrder ||
        a.label.localeCompare(b.label, "de") ||
        compareDurations(a.duration, b.duration)
    );

  const kpis = [
    { label: "Umsatz heute", value: formatEUR(todayCents) },
    { label: "Umsatz 30 Tage", value: formatEUR(last30._sum.totalCents ?? 0) },
    { label: "Umsatz gesamt", value: formatEUR(total._sum.totalCents ?? 0) },
    { label: "Bestellungen (30 Tage)", value: String(last30._count) },
    { label: "Customer", value: String(customers) },
    { label: "Benutzer gesamt", value: String(usersTotal) },
  ];

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <h1 className="a-title">Dashboard</h1>
          <p className="a-sub">Überblick über Umsatz, Bestand und Bestellungen. Umsätze zählen nur bezahlte Bestellungen.</p>
        </div>
      </header>

      <section className="a-kpis" aria-label="Kennzahlen">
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
            <h2>Niedriger Lagerbestand</h2>
            <Link href="/admin/keys" className="a-link">Lagerbestand →</Link>
          </div>
          {lowStock.length === 0 ? (
            <p className="a-empty">Alle aktiven Laufzeiten haben mindestens 3 verfügbare Keys.</p>
          ) : (
            <ul className="a-list">
              {lowStock.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/keys/${encodeURIComponent(p.productId)}`} className="a-list-row">
                    <span className="a-list-main">
                      <b>{p.label}</b>
                      <small>{p.category}</small>
                    </span>
                    <span className={`a-badge ${p.available === 0 ? "a-badge-bad" : "a-badge-warn"}`}>
                      {p.available === 0 ? "⚠ Ausverkauft" : `⚠ ${p.available} verfügbar`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="a-card">
          <div className="a-card-head">
            <h2>Neueste Bestellungen</h2>
            <Link href="/admin/orders" className="a-link">Alle →</Link>
          </div>
          {latest.length === 0 ? (
            <p className="a-empty">Noch keine Bestellungen.</p>
          ) : (
            <div className="a-table-wrap">
              <table className="a-table">
                <thead>
                  <tr>
                    <th>Datum</th>
                    <th>E-Mail</th>
                    <th className="r">Artikel</th>
                    <th className="r">Summe</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {latest.map((o) => (
                    <tr key={o.id}>
                      <td className="a-nowrap a-num"><Link href={`/admin/orders/${o.id}`} className="a-link">{formatDateTime(o.createdAt)}</Link></td>
                      <td className="a-ellipsis">{o.email}</td>
                      <td className="r a-num">{o._count.items}</td>
                      <td className="r a-num a-nowrap">{formatEUR(o.totalCents)}</td>
                      <td><OrderStatusBadge status={o.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
