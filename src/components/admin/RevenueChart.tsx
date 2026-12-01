import { formatEUR } from "@/lib/format";

export type RevenueDay = { key: string; cents: number };

const dayLabel = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const weekdayLabel = new Intl.DateTimeFormat("de-DE", { weekday: "short", timeZone: "UTC" });
const compact = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  notation: "compact",
  maximumFractionDigits: 1,
});

/** "Schöne" Obergrenze für die Achse (1, 2, 2.5, 5 × 10^n). */
function niceMax(v: number): number {
  if (v <= 0) return 1000;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * exp >= v) return m * exp;
  return 10 * exp;
}

function parseKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Einfaches Säulendiagramm (CSS), Werte maßstabsgetreu zur Achse. */
export default function RevenueChart({ days, todayKey }: { days: RevenueDay[]; todayKey: string }) {
  const max = niceMax(Math.max(0, ...days.map((d) => d.cents)));
  const total = days.reduce((s, d) => s + d.cents, 0);
  const ticks = [max, max / 2, 0];

  return (
    <figure className="a-chart">
      <figcaption className="a-chart-head">
        <span>Umsatz der letzten {days.length} Tage</span>
        <b className="a-num">{formatEUR(total)}</b>
      </figcaption>
      <div className="a-chart-scroll">
        <div className="a-chart-body" role="img" aria-label={`Säulendiagramm: Umsatz pro Tag, insgesamt ${formatEUR(total)}`}>
          <div className="a-chart-axis" aria-hidden="true">
            {ticks.map((t) => (
              <span key={t}>{compact.format(t / 100)}</span>
            ))}
          </div>
          <div className="a-chart-plot">
            <div className="a-chart-grid" aria-hidden="true">
              <i /><i /><i />
            </div>
            {days.map((d) => {
              const date = parseKey(d.key);
              const pct = (d.cents / max) * 100;
              const label = `${weekdayLabel.format(date)} ${dayLabel.format(date)}: ${formatEUR(d.cents)}`;
              return (
                <div key={d.key} className={`a-bar-col${d.key === todayKey ? " today" : ""}`} tabIndex={0} aria-label={label}>
                  <div className="a-bar-track">
                    {d.cents > 0 ? <div className="a-bar" style={{ height: `${pct}%` }} /> : null}
                    <span className="a-bar-tip" role="tooltip">{label}</span>
                  </div>
                  <span className="a-bar-label">
                    <span>{weekdayLabel.format(date)}</span>
                    <span className="a-num">{dayLabel.format(date)}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <details className="a-chart-table">
        <summary>Als Tabelle anzeigen</summary>
        <div className="a-table-wrap">
          <table className="a-table">
            <thead>
              <tr><th>Tag</th><th className="r">Umsatz</th></tr>
            </thead>
            <tbody>
              {days.map((d) => {
                const date = parseKey(d.key);
                return (
                  <tr key={d.key}>
                    <td>{weekdayLabel.format(date)} {dayLabel.format(date)}</td>
                    <td className="r a-num">{formatEUR(d.cents)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
