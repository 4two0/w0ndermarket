import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { getFormat, getT } from "@/lib/i18n/server";
import { setUserBanned, setUserRole } from "@/lib/admin-actions";
import ConfirmAction from "@/components/admin/ConfirmAction";
import BalanceAdjustForm from "@/components/admin/BalanceAdjustForm";
import { OrderStatusBadge, RoleBadge } from "@/components/admin/StatusBadge";
import { safeDecode, shortId } from "@/components/admin/utils";

type Props = { params: { id: string } };

export default async function UserDetail({ params }: Props) {
  const admin = await requirePermission("users");
  const [t, { eur: formatEUR, date: formatDate, dateTime: formatDateTime }] = await Promise.all([
    getT("admin"),
    getFormat(),
  ]);
  const user = await db.user.findUnique({
    where: { id: safeDecode(params.id) },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      customerSince: true,
      banned: true,
      balanceCents: true,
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
          <Link href="/admin/users" className="a-back">{t("user.back")}</Link>
          <h1 className="a-title a-break">{user.email}</h1>
          <p className="a-sub">
            {user.name ?? t("user.noName")}{isSelf ? t("user.self") : ""}
          </p>
        </div>
        <div className="a-badges">
          <RoleBadge role={user.role} />
          {user.customerSince ? <span className="a-badge a-badge-accent">{t("common.customerBadge")}</span> : null}
          {user.banned ? <span className="a-badge a-badge-bad">{t("common.bannedBadge")}</span> : null}
        </div>
      </header>

      <section className="a-kpis a-kpis-3" aria-label={t("common.kpiAria")}>
        <div className="a-kpi"><span className="a-kpi-label">{t("user.orders")}</span><b className="a-kpi-value a-num">{user.orders.length}</b></div>
        <div className="a-kpi"><span className="a-kpi-label">{t("user.paidOrders")}</span><b className="a-kpi-value a-num">{paid.length}</b></div>
        <div className="a-kpi"><span className="a-kpi-label">{t("user.revenue")}</span><b className="a-kpi-value a-num">{formatEUR(spent)}</b></div>
      </section>

      <div className="a-cols">
        <section className="a-card">
          <div className="a-card-head"><h2>{t("user.info")}</h2></div>
          <dl className="a-dl">
            <dt>{t("user.email")}</dt>
            <dd className="a-break">{user.email}</dd>
            <dt>{t("user.name")}</dt>
            <dd>{user.name ?? <span className="a-muted">–</span>}</dd>
            <dt>{t("user.role")}</dt>
            <dd><RoleBadge role={user.role} /></dd>
            <dt>{t("user.customerSince")}</dt>
            <dd className="a-num">{user.customerSince ? formatDate(user.customerSince) : <span className="a-muted">{t("user.noPurchase")}</span>}</dd>
            <dt>{t("user.registered")}</dt>
            <dd className="a-num">{formatDateTime(user.createdAt)}</dd>
            <dt>{t("user.updated")}</dt>
            <dd className="a-num">{formatDateTime(user.updatedAt)}</dd>
            <dt>{t("user.userId")}</dt>
            <dd><code className="a-key">{user.id}</code></dd>
          </dl>
        </section>

        <section className="a-card">
          <div className="a-card-head"><h2>{t("user.actions")}</h2></div>
          <div className="a-action-block">
            <h3>{t("user.roleTitle")}</h3>
            {isSelf ? (
              <p className="a-sub">{t("user.cannotDemoteSelf")}</p>
            ) : user.role === "ADMIN" ? (
              <>
                <p className="a-sub">{t("user.revokeInfo")}</p>
                <ConfirmAction
                  action={setUserRole}
                  fields={{ id: user.id, role: "USER" }}
                  label={t("user.revokeLabel")}
                  question={t("user.revokeQuestion")}
                  confirmLabel={t("user.revokeConfirm")}
                  variant="danger"
                />
              </>
            ) : (
              <>
                <p className="a-sub">{t("user.grantInfo")}</p>
                <ConfirmAction
                  action={setUserRole}
                  fields={{ id: user.id, role: "ADMIN" }}
                  label={t("user.grantLabel")}
                  question={t("user.grantQuestion")}
                  confirmLabel={t("user.grantConfirm")}
                />
              </>
            )}
          </div>

          <div className="a-action-block">
            <h3>{t("user.banTitle")}</h3>
            {isSelf ? (
              <p className="a-sub">{t("user.cannotBanSelf")}</p>
            ) : user.banned ? (
              <>
                <p className="a-sub">{t("user.bannedInfo")}</p>
                <ConfirmAction
                  action={setUserBanned}
                  fields={{ id: user.id, banned: "false" }}
                  label={t("user.unbanLabel")}
                  question={t("user.unbanQuestion")}
                  confirmLabel={t("user.unbanConfirm")}
                />
              </>
            ) : (
              <>
                <p className="a-sub">{t("user.banInfo")}</p>
                <ConfirmAction
                  action={setUserBanned}
                  fields={{ id: user.id, banned: "true" }}
                  label={t("user.banLabel")}
                  question={t("user.banQuestion")}
                  confirmLabel={t("user.banConfirm")}
                  variant="danger"
                />
              </>
            )}
          </div>
          <div className="a-action-block">
            <BalanceAdjustForm id={user.id} balanceCents={user.balanceCents} />
          </div>
        </section>
      </div>

      <section className="a-card a-card-flush">
        <div className="a-card-head a-pad">
          <h2>{t("user.orders")} <span className="a-count a-num">{user.orders.length}</span></h2>
        </div>
        {user.orders.length === 0 ? (
          <p className="a-empty">{t("user.noOrders")}</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>{t("table.order")}</th>
                  <th>{t("table.date")}</th>
                  <th className="r">{t("table.items")}</th>
                  <th className="r">{t("table.total")}</th>
                  <th>{t("table.status")}</th>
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
