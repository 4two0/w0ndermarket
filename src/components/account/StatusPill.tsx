export default function StatusPill({ status }: { status: string }) {
  if (status === "REFUNDED") return <span className="acc-pill acc-pill-refunded">Erstattet</span>;
  if (status === "PAID") return <span className="acc-pill acc-pill-paid">Bezahlt</span>;
  return <span className="acc-pill">{status}</span>;
}
