import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { getFormat, getT } from "@/lib/i18n/server";
import Pagination from "@/components/admin/Pagination";
import { RoleBadge } from "@/components/admin/StatusBadge";
import { firstParam, pageParam } from "@/components/admin/utils";

const PER_PAGE = 25;

const num = (chunks: string) => <span className="a-num">{chunks}</span>;

type Props = { searchParams: Record<string, string | string[] | undefined> };

export default async function AdminUsers({ searchParams }: Props) {
  await requirePermission("users");
  const [t, { eur: formatEUR, date: formatDate }] = await Promise.all([getT("admin"), getFormat()]);
  const q = firstParam(searchParams.q).trim().slice(0, 200);
  const filterRaw = firstParam(searchParams.filter);
  const filter = ["customer", "admin", "banned"].includes(filterRaw) ? filterRaw : "";

  const where: Prisma.UserWhereInput = {};
  if (q) {
    where.OR = [
      { email: { contains: q.toLowerCase() } },
      { email: { contains: q } },
      { name: { contains: q } },
    ];
  }
  if (filter === "customer") where.customerSince = { not: null };
  if (filter === "admin") where.role = "ADMIN";
  if (filter === "banned") where.banned = true;

  const count = await db.user.count({ where });
  const totalPages = Math.max(1, Math.ceil(count / PER_PAGE));
  const page = Math.min(pageParam(searchParams.page), totalPages);

  const users = await db.user.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * PER_PAGE,
    take: PER_PAGE,
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      customerSince: true,
      banned: true,
      createdAt: true,
      _count: { select: { orders: true } },
    },
  });

  const spent = users.length
    ? await db.order.groupBy({
        by: ["userId"],
        where: { userId: { in: users.map((u) => u.id) }, status: "PAID" },
        _sum: { totalCents: true },
      })
    : [];
  const spentMap = new Map(spent.map((s) => [s.userId, s._sum.totalCents ?? 0]));

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <h1 className="a-title">{t("users.title")}</h1>
          <p className="a-sub">{t.rich("users.found", { num }, { count })}</p>
        </div>
      </header>

      <form className="a-filters" method="get" role="search">
        <input type="search" name="q" defaultValue={q} className="a-input" placeholder={t("users.searchPlaceholder")} aria-label={t("users.searchAria")} />
        <select name="filter" defaultValue={filter} className="a-input a-select" aria-label={t("users.filterAria")}>
          <option value="">{t("users.filterAll")}</option>
          <option value="customer">{t("users.filterCustomer")}</option>
          <option value="admin">{t("users.filterAdmin")}</option>
          <option value="banned">{t("users.filterBanned")}</option>
        </select>
        <button type="submit" className="a-btn a-btn-primary">{t("common.search")}</button>
        {q || filter ? <Link href="/admin/users" className="a-btn a-btn-ghost">{t("common.reset")}</Link> : null}
      </form>

      <section className="a-card a-card-flush">
        {users.length === 0 ? (
          <p className="a-empty">{t("users.empty")}</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>{t("table.email")}</th>
                  <th>{t("table.name")}</th>
                  <th>{t("table.role")}</th>
                  <th>{t("dashboard.customers")}</th>
                  <th>{t("table.status")}</th>
                  <th className="r">{t("nav.orders")}</th>
                  <th className="r">{t("table.revenue")}</th>
                  <th>{t("table.registered")}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="a-ellipsis"><Link href={`/admin/users/${u.id}`} className="a-link"><b>{u.email}</b></Link></td>
                    <td className="a-ellipsis">{u.name ?? <span className="a-muted">–</span>}</td>
                    <td><RoleBadge role={u.role} /></td>
                    <td>
                      {u.customerSince ? (
                        <span className="a-badge a-badge-accent" title={t("users.customerSinceTitle", { date: formatDate(u.customerSince) })}>{t("common.customerBadge")}</span>
                      ) : (
                        <span className="a-muted">–</span>
                      )}
                    </td>
                    <td>{u.banned ? <span className="a-badge a-badge-bad">{t("common.bannedBadge")}</span> : <span className="a-badge a-badge-good">{t("common.active")}</span>}</td>
                    <td className="r a-num">{u._count.orders}</td>
                    <td className="r a-num a-nowrap">{formatEUR(spentMap.get(u.id) ?? 0)}</td>
                    <td className="a-nowrap a-num">{formatDate(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Pagination page={page} totalPages={totalPages} basePath="/admin/users" params={{ q, filter }} />
    </div>
  );
}
