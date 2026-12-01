"use client";

import Link from "next/link";
import { useFormat, useT } from "@/lib/i18n/client";
import StatusPill from "./StatusPill";
import { shortId } from "./short-id";

export type OrderRow = {
  id: string;
  createdAt: Date;
  totalCents: number;
  status: string;
  _count: { items: number };
};


export default function OrderList({ orders }: { orders: OrderRow[] }) {
  const t = useT("account");
  const fmt = useFormat();
  return (
    <ul className="acc-orders">
      {orders.map((o) => (
        <li key={o.id}>
          <Link href={`/account/orders/${o.id}`} className="acc-order">
            <div className="acc-order-main">
              <b className="acc-mono">{shortId(o.id)}</b>
              <span className="acc-muted">
                {fmt.date(o.createdAt)} · {t("orders.items", { count: o._count.items })}
              </span>
            </div>
            <div className="acc-order-side">
              <span className="acc-amount">{fmt.eur(o.totalCents)}</span>
              <StatusPill status={o.status} />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
