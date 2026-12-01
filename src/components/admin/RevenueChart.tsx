"use client";

import { useMemo } from "react";
import { INTL_TAGS } from "@/lib/i18n/config";
import { useFormat, useLocale, useT } from "@/lib/i18n/client";

export type RevenueDay = { key: string; cents: number };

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
  const t = useT("admin");
  const locale = useLocale();
  const { eur: formatEUR } = useFormat();
  const { dayLabel, weekdayLabel, compact } = useMemo(() => {
    const tag = INTL_TAGS[locale];
    return {
      dayLabel: new Intl.DateTimeFormat(tag, { day: "2-digit", month: "2-digit", timeZone: "UTC" }),
      weekdayLabel: new Intl.DateTimeFormat(tag, { weekday: "short", timeZone: "UTC" }),
      compact: new Intl.NumberFormat(tag, {
        style: "currency",
        currency: "EUR",
        notation: "compact",
        maximumFractionDigits: 1,
      }),
    };
  }, [locale]);
  const max = niceMax(Math.max(0, ...days.map((d) => d.cents)));
  const total = days.reduce((s, d) => s + d.cents, 0);
  const ticks = [max, max / 2, 0];

  return (
    <figure className="a-chart">
      <figcaption className="a-chart-head">
        <span>{t("chart.title", { count: days.length })}</span>
        <b className="a-num">{formatEUR(total)}</b>
      </figcaption>
      <div className="a-chart-scroll">
        <div className="a-chart-body" role="img" aria-label={t("chart.aria", { total: formatEUR(total) })}>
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
        <summary>{t("chart.showTable")}</summary>
        <div className="a-table-wrap">
          <table className="a-table">
            <thead>
              <tr><th>{t("chart.day")}</th><th className="r">{t("chart.revenue")}</th></tr>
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
