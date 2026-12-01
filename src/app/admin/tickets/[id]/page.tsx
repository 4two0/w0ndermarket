import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { getFormat, getT } from "@/lib/i18n/server";
import { setTicketStatus } from "@/lib/admin-actions";
import ConfirmAction from "@/components/admin/ConfirmAction";
import TicketReplyForm from "@/components/admin/TicketReplyForm";
import { safeDecode } from "@/components/admin/utils";

type Props = { params: { id: string } };

export default async function AdminTicketDetail({ params }: Props) {
  await requirePermission("tickets");
  const [tx, fmt] = await Promise.all([getT("adminx"), getFormat()]);

  const ticket = await db.ticket.findUnique({
    where: { id: safeDecode(params.id) },
    include: {
      user: { select: { id: true, email: true, name: true } },
      order: { select: { id: true } },
      messages: {
        orderBy: { createdAt: "asc" },
        include: { author: { select: { email: true, name: true } } },
      },
    },
  });
  if (!ticket) notFound();

  const isClosed = ticket.status === "CLOSED";
  const statusLabel = isClosed
    ? tx("tickets.statusClosed")
    : ticket.status === "ANSWERED"
      ? tx("tickets.statusAnswered")
      : tx("tickets.statusOpen");

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <Link href="/admin/tickets" className="a-back">{tx("tickets.back")}</Link>
          <h1 className="a-title a-break">{ticket.subject}</h1>
          <p className="a-sub">
            {ticket.user.name ?? ticket.user.email}
            {ticket.order ? ` · ${tx("tickets.orderRef")} ` : ""}
            {ticket.order ? <Link href={`/admin/orders/${ticket.order.id}`} className="a-link a-mono">{ticket.order.id}</Link> : null}
          </p>
        </div>
        <div className="a-badges">
          <span className={`a-badge ${isClosed ? "" : ticket.status === "ANSWERED" ? "a-badge-good" : "a-badge-warn"}`}>{statusLabel}</span>
        </div>
      </header>

      <section className="a-card">
        <div className="a-card-head"><h2>{tx("tickets.thread")}</h2></div>
        {ticket.messages.length === 0 ? (
          <p className="a-empty">{tx("tickets.empty")}</p>
        ) : (
          <ul className="a-list">
            {ticket.messages.map((m) => (
              <li key={m.id} className="a-list-row" style={{ display: "block" }}>
                <div className="a-inline" style={{ justifyContent: "space-between", gap: "0.5rem" }}>
                  <span>
                    {m.isStaff
                      ? <span className="a-badge a-badge-accent">{tx("tickets.staffBadge")}</span>
                      : <span className="a-badge">{tx("tickets.customerBadge")}</span>}
                    {" "}
                    <b>{m.author.name ?? m.author.email}</b>
                  </span>
                  <small className="a-muted a-num">{fmt.dateTime(m.createdAt)}</small>
                </div>
                <p style={{ whiteSpace: "pre-wrap", marginTop: "0.5rem" }}>{m.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="a-card">
        {isClosed ? (
          <>
            <p className="a-sub">{tx("tickets.closedInfo")}</p>
            <ConfirmAction
              action={setTicketStatus}
              fields={{ ticketId: ticket.id, status: "OPEN" }}
              label={tx("tickets.reopenLabel")}
              question={tx("tickets.reopenQ")}
              confirmLabel={tx("tickets.reopenConfirm")}
            />
          </>
        ) : (
          <>
            <div className="a-card-head"><h2>{tx("tickets.replyLabel")}</h2></div>
            <TicketReplyForm ticketId={ticket.id} />
            <div className="a-action-block">
              <ConfirmAction
                action={setTicketStatus}
                fields={{ ticketId: ticket.id, status: "CLOSED" }}
                label={tx("tickets.closeLabel")}
                question={tx("tickets.closeQ")}
                confirmLabel={tx("tickets.closeConfirm")}
                variant="danger"
              />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
