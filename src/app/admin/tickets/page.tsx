import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { getFormat, getT } from "@/lib/i18n/server";
import Pagination from "@/components/admin/Pagination";
import { firstParam, pageParam, shortId } from "@/components/admin/utils";

const PER_PAGE = 25;
const num = (chunks: string) => <span className="a-num">{chunks}</span>;

function statusBadge(status: string, labels: { open: string; answered: string; closed: string }) {
  if (status === "CLOSED") return <span className="a-badge">{labels.closed}</span>;
  if (status === "ANSWERED") return <span className="a-badge a-badge-good">{labels.answered}</span>;
  return <span className="a-badge a-badge-warn">{labels.open}</span>;
}

type Props = { searchParams: Record<string, string | string[] | undefined> };

export default async function AdminTickets({ searchParams }: Props) {
  await requirePermission("tickets");
  const [tx, fmt] = await Promise.all([getT("adminx"), getFormat()]);

  const statusRaw = firstParam(searchParams.status);
  const status = ["OPEN", "ANSWERED", "CLOSED"].includes(statusRaw) ? statusRaw : "";

  const where: Prisma.TicketWhereInput = {};
  if (status) where.status = status;

  const count = await db.ticket.count({ where });
  const totalPages = Math.max(1, Math.ceil(count / PER_PAGE));
  const page = Math.min(pageParam(searchParams.page), totalPages);

  const tickets = await db.ticket.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    skip: (page - 1) * PER_PAGE,
    take: PER_PAGE,
    select: {
      id: true,
      subject: true,
      status: true,
      updatedAt: true,
      user: { select: { email: true, name: true } },
      _count: { select: { messages: true } },
    },
  });

  const labels = { open: tx("tickets.statusOpen"), answered: tx("tickets.statusAnswered"), closed: tx("tickets.statusClosed") };
  const filters: { key: string; label: string }[] = [
    { key: "", label: tx("tickets.filterAll") },
    { key: "OPEN", label: tx("tickets.filterOpen") },
    { key: "ANSWERED", label: tx("tickets.filterAnswered") },
    { key: "CLOSED", label: tx("tickets.filterClosed") },
  ];

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <h1 className="a-title">{tx("tickets.title")}</h1>
          <p className="a-sub">{tx.rich("tickets.found", { num }, { count })}</p>
        </div>
      </header>

      <nav className="a-filters" aria-label={tx("common.status")}>
        {filters.map((f) => (
          <Link
            key={f.key || "all"}
            href={f.key ? `/admin/tickets?status=${f.key}` : "/admin/tickets"}
            className={`a-btn a-btn-sm${f.key === status ? " a-btn-primary" : ""}`}
            aria-current={f.key === status ? "page" : undefined}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      <section className="a-card a-card-flush">
        {tickets.length === 0 ? (
          <p className="a-empty">{tx("tickets.empty")}</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>{tx("tickets.subject")}</th>
                  <th>{tx("tickets.user")}</th>
                  <th className="r">{tx("tickets.thread")}</th>
                  <th>{tx("common.status")}</th>
                  <th>{tx("tickets.updated")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((ticket) => (
                  <tr key={ticket.id}>
                    <td className="a-ellipsis"><Link href={`/admin/tickets/${ticket.id}`} className="a-link"><b>{ticket.subject}</b></Link></td>
                    <td className="a-ellipsis">{ticket.user.name ?? ticket.user.email}</td>
                    <td className="r a-num">{ticket._count.messages}</td>
                    <td>{statusBadge(ticket.status, labels)}</td>
                    <td className="a-nowrap a-num">{fmt.dateTime(ticket.updatedAt)}</td>
                    <td><Link href={`/admin/tickets/${ticket.id}`} className="a-link a-mono">{shortId(ticket.id)}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Pagination page={page} totalPages={totalPages} basePath="/admin/tickets" params={{ status }} />
    </div>
  );
}
