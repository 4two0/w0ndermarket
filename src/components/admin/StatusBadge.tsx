export function OrderStatusBadge({ status }: { status: string }) {
  if (status === "REFUNDED") return <span className="a-badge a-badge-warn">↺ Erstattet</span>;
  return <span className="a-badge a-badge-good">✓ Bezahlt</span>;
}

export function RoleBadge({ role }: { role: string }) {
  return role === "ADMIN" ? <span className="a-badge a-badge-accent">Admin</span> : <span className="a-badge">User</span>;
}
