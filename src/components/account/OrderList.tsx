import Link from "next/link";
import { formatDate, formatEUR } from "@/lib/format";
import StatusPill from "./StatusPill";

export type OrderRow = {
  id: string;
  createdAt: Date;
  totalCents: number;
  status: string;
  _count: { items: number };
};

export function shortId(id: string): string {
  return `#${id.slice(-8).toUpperCase()}`;
}

export default function OrderList({ orders }: { orders: OrderRow[] }) {
  return (
    <ul className="acc-orders">
      {orders.map((o) => (
        <li key={o.id}>
          <Link href={`/account/orders/${o.id}`} className="acc-order">
            <div className="acc-order-main">
              <b className="acc-mono">{shortId(o.id)}</b>
              <span className="acc-muted">
                {formatDate(o.createdAt)} · {o._count.items} Artikel
              </span>
            </div>
            <div className="acc-order-side">
              <span className="acc-amount">{formatEUR(o.totalCents)}</span>
              <StatusPill status={o.status} />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
