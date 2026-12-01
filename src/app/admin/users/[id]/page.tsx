import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, formatDateTime, formatEUR } from "@/lib/format";
import { setUserBanned, setUserRole } from "@/lib/admin-actions";
import ConfirmAction from "@/components/admin/ConfirmAction";
import { OrderStatusBadge, RoleBadge } from "@/components/admin/StatusBadge";
import { safeDecode, shortId } from "@/components/admin/utils";

type Props = { params: { id: string } };

export default async function UserDetail({ params }: Props) {
  const admin = await requireAdmin();
  const user = await db.user.findUnique({
    where: { id: safeDecode(params.id) },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      customerSince: true,
      banned: true,
      createdAt: true,
      updatedAt: true,
      orders: {
        orderBy: { createdAt: "desc" },
        select: { id: true, totalCents: true, status: true, createdAt: true, _count: { select: { items: true } } },
      },
    },
  });
  if (!user) notFound();

  const isSelf = user.id === admin.id;
  const paid = user.orders.filter((o) => o.status === "PAID");
  const spent = paid.reduce((s, o) => s + o.totalCents, 0);

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <Link href="/admin/users" className="a-back">← Benutzer</Link>
          <h1 className="a-title a-break">{user.email}</h1>
          <p className="a-sub">
            {user.name ?? "Kein Name hinterlegt"}{isSelf ? " · Das bist du" : ""}
          </p>
        </div>
        <div className="a-badges">
          <RoleBadge role={user.role} />
          {user.customerSince ? <span className="a-badge a-badge-accent">★ Customer</span> : null}
          {user.banned ? <span className="a-badge a-badge-bad">⛔ Gesperrt</span> : null}
        </div>
      </header>

      <section className="a-kpis a-kpis-3" aria-label="Kennzahlen">
        <div className="a-kpi"><span className="a-kpi-label">Bestellungen</span><b className="a-kpi-value a-num">{user.orders.length}</b></div>
        <div className="a-kpi"><span className="a-kpi-label">Davon bezahlt</span><b className="a-kpi-value a-num">{paid.length}</b></div>
        <div className="a-kpi"><span className="a-kpi-label">Umsatz</span><b className="a-kpi-value a-num">{formatEUR(spent)}</b></div>
      </section>

      <div className="a-cols">
        <section className="a-card">
          <div className="a-card-head"><h2>Informationen</h2></div>
          <dl className="a-dl">
            <dt>E-Mail</dt>
            <dd className="a-break">{user.email}</dd>
            <dt>Name</dt>
            <dd>{user.name ?? <span className="a-muted">–</span>}</dd>
            <dt>Rolle</dt>
            <dd><RoleBadge role={user.role} /></dd>
            <dt>Customer seit</dt>
            <dd className="a-num">{user.customerSince ? formatDate(user.customerSince) : <span className="a-muted">Noch kein Kauf</span>}</dd>
            <dt>Registriert</dt>
            <dd className="a-num">{formatDateTime(user.createdAt)}</dd>
            <dt>Zuletzt geändert</dt>
            <dd className="a-num">{formatDateTime(user.updatedAt)}</dd>
            <dt>Benutzer-ID</dt>
            <dd><code className="a-key">{user.id}</code></dd>
          </dl>
        </section>

        <section className="a-card">
          <div className="a-card-head"><h2>Aktionen</h2></div>
          <div className="a-action-block">
            <h3>Rolle</h3>
            {isSelf ? (
              <p className="a-sub">Du kannst dir die Admin-Rolle nicht selbst entziehen.</p>
            ) : user.role === "ADMIN" ? (
              <>
                <p className="a-sub">Entzieht den Zugriff auf das Admin-Panel.</p>
                <ConfirmAction
                  action={setUserRole}
                  fields={{ id: user.id, role: "USER" }}
                  label="Admin-Rolle entziehen"
                  question="Wirklich zum normalen User machen?"
                  confirmLabel="Ja, entziehen"
                  variant="danger"
                />
              </>
            ) : (
              <>
                <p className="a-sub">Gibt vollen Zugriff auf das Admin-Panel.</p>
                <ConfirmAction
                  action={setUserRole}
                  fields={{ id: user.id, role: "ADMIN" }}
                  label="Zum Admin machen"
                  question="Wirklich Admin-Rechte vergeben?"
                  confirmLabel="Ja, Admin machen"
                />
              </>
            )}
          </div>

          <div className="a-action-block">
            <h3>Sperre</h3>
            {isSelf ? (
              <p className="a-sub">Du kannst dich nicht selbst sperren.</p>
            ) : user.banned ? (
              <>
                <p className="a-sub">Der Benutzer ist gesperrt und kann sich nicht anmelden.</p>
                <ConfirmAction
                  action={setUserBanned}
                  fields={{ id: user.id, banned: "false" }}
                  label="Sperre aufheben"
                  question="Sperre wirklich aufheben?"
                  confirmLabel="Ja, entsperren"
                />
              </>
            ) : (
              <>
                <p className="a-sub">Gesperrte Benutzer werden sofort abgemeldet und können sich nicht mehr anmelden.</p>
                <ConfirmAction
                  action={setUserBanned}
                  fields={{ id: user.id, banned: "true" }}
                  label="Benutzer sperren"
                  question="Benutzer wirklich sperren?"
                  confirmLabel="Ja, sperren"
                  variant="danger"
                />
              </>
            )}
          </div>
        </section>
      </div>

      <section className="a-card a-card-flush">
        <div className="a-card-head a-pad">
          <h2>Bestellungen <span className="a-count a-num">{user.orders.length}</span></h2>
        </div>
        {user.orders.length === 0 ? (
          <p className="a-empty">Dieser Benutzer hat noch keine Bestellungen.</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>Bestellung</th>
                  <th>Datum</th>
                  <th className="r">Artikel</th>
                  <th className="r">Summe</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {user.orders.map((o) => (
                  <tr key={o.id}>
                    <td><Link href={`/admin/orders/${o.id}`} className="a-link a-mono">{shortId(o.id)}</Link></td>
                    <td className="a-nowrap a-num">{formatDateTime(o.createdAt)}</td>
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
  );
}
