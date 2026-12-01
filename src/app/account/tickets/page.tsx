import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getFormat, getT } from "@/lib/i18n/server";
import { listUserTickets, type TicketStatus } from "@/lib/tickets";
import { shortId } from "@/components/account/short-id";
import SubmitButton from "@/components/account/SubmitButton";
import { openTicket } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("support.metaTitle") }) };
}

export const dynamic = "force-dynamic";

// Farbliche Einordnung der Ticket-Status (nutzt die globalen Token-Farben).
function pillClass(status: string): string {
  if (status === "ANSWERED") return "acc-pill acc-pill-paid";
  if (status === "CLOSED") return "acc-pill acc-pill-refunded";
  return "acc-pill";
}

export default async function TicketsPage({ searchParams }: { searchParams: { err?: string } }) {
  const user = await requireUser("/account/tickets");

  const [tickets, orders, t, fmt] = await Promise.all([
    listUserTickets(user.id),
    db.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, createdAt: true },
      take: 50,
    }),
    getT("support"),
    getFormat(),
  ]);

  return (
    <>
      <div className="acc-head">
        <h1 className="chrome">{t("title")}</h1>
        <p className="acc-muted">{t("intro")}</p>
      </div>

      <section className="acc-card">
        <h2 className="acc-h2">{t("new.title")}</h2>
        <form action={openTicket} className="acc-form">
          {searchParams.err === "missing" && (
            <p className="acc-alert acc-alert-error" role="alert">
              {t("new.errorMissing")}
            </p>
          )}
          <label className="acc-field">
            <span>{t("new.subject")}</span>
            <input type="text" name="subject" required maxLength={120} autoComplete="off" />
          </label>
          {orders.length > 0 && (
            <label className="acc-field">
              <span>
                {t("new.order")} <em>{t("new.orderOptional")}</em>
              </span>
              <select name="orderId" className="st-select" defaultValue="">
                <option value="">{t("new.orderNone")}</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {shortId(o.id)} · {fmt.date(o.createdAt)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="acc-field">
            <span>{t("new.message")}</span>
            <textarea name="body" className="st-select" rows={4} required maxLength={4000} placeholder={t("new.messagePlaceholder")} />
          </label>
          <SubmitButton pendingText={t("new.sending")} className="btn-primary acc-btn-inline">
            {t("new.submit")}
          </SubmitButton>
        </form>
      </section>

      <section className="acc-card">
        <div className="acc-section-head">
          <h2>{t("list.title")}</h2>
        </div>
        {tickets.length === 0 ? (
          <p className="acc-empty">{t("list.empty")}</p>
        ) : (
          <ul className="acc-orders">
            {tickets.map((ticket) => (
              <li key={ticket.id}>
                <Link href={`/account/tickets/${ticket.id}`} className="acc-order">
                  <div className="acc-order-main">
                    <b>{ticket.subject}</b>
                    <span className="acc-muted">
                      {fmt.date(ticket.updatedAt)} · {t("list.messages", { count: ticket._count.messages })}
                    </span>
                  </div>
                  <div className="acc-order-side">
                    <span className={pillClass(ticket.status)}>{t(`status.${ticket.status as TicketStatus}`)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <style>{`
        .st-select {
          width: 100%; background: var(--bg); color: var(--fg);
          border: 1px solid var(--line); border-radius: 10px;
          padding: 11px 13px; font: inherit; font-size: 1rem; resize: vertical;
        }
        .st-select:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px rgba(59,130,246,.25); }
        textarea.st-select { min-height: 92px; }
      `}</style>
    </>
  );
}
