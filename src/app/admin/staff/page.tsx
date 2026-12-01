import type { Prisma } from "@prisma/client";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { parsePermissions } from "@/lib/permissions";
import { firstParam } from "@/components/admin/utils";
import StaffForm from "@/components/admin/StaffForm";

const num = (chunks: string) => <span className="a-num">{chunks}</span>;

type Props = { searchParams: Record<string, string | string[] | undefined> };

export default async function AdminStaff({ searchParams }: Props) {
  const admin = await requireAdmin();
  const tx = await getT("adminx");

  const q = firstParam(searchParams.q).trim().slice(0, 200);
  const where: Prisma.UserWhereInput = {};
  if (q) {
    where.OR = [
      { email: { contains: q.toLowerCase() } },
      { email: { contains: q } },
      { name: { contains: q } },
    ];
  }

  // Team- und Admin-Konten zuerst, dann nach Erstellung.
  const users = await db.user.findMany({
    where,
    orderBy: [{ role: "desc" }, { createdAt: "desc" }],
    take: 50,
    select: { id: true, email: true, name: true, role: true, permissions: true, banned: true },
  });

  const roleLabel = (role: string) =>
    role === "ADMIN" ? tx("staff.roleAdmin") : role === "STAFF" ? tx("staff.roleStaff") : tx("staff.roleUser");

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <h1 className="a-title">{tx("staff.title")}</h1>
          <p className="a-sub">{tx("staff.sub")} · {tx.rich("staff.found", { num }, { count: users.length })}</p>
        </div>
      </header>

      <form className="a-filters" method="get" role="search">
        <input type="search" name="q" defaultValue={q} className="a-input" placeholder={tx("staff.searchPlaceholder")} aria-label={tx("staff.searchAria")} />
        <button type="submit" className="a-btn a-btn-primary">{tx("common.search")}</button>
        {q ? <Link href="/admin/staff" className="a-btn a-btn-ghost">{tx("common.reset")}</Link> : null}
      </form>

      {users.length === 0 ? (
        <section className="a-card"><p className="a-empty">{tx("staff.empty")}</p></section>
      ) : (
        users.map((u) => {
          const isSelf = u.id === admin.id;
          return (
            <section className="a-card" key={u.id}>
              <div className="a-card-head">
                <h2 className="a-break">
                  {u.name ?? u.email}
                  {isSelf ? tx("staff.self") : ""}
                </h2>
                <div className="a-badges">
                  <span className={`a-badge ${u.role === "ADMIN" ? "a-badge-accent" : u.role === "STAFF" ? "a-badge-good" : ""}`}>{roleLabel(u.role)}</span>
                  {u.banned ? <span className="a-badge a-badge-bad">{tx("staff.banned")}</span> : null}
                </div>
              </div>
              <p className="a-sub a-break">{u.email}</p>
              <StaffForm id={u.id} role={u.role} permissions={parsePermissions(u.permissions)} banned={u.banned} isSelf={isSelf} />
            </section>
          );
        })
      )}
    </div>
  );
}
