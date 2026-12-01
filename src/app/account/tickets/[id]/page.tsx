import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { getTicketForUser, type TicketStatus } from "@/lib/tickets";
import TicketThread from "@/components/support/TicketThread";
import { shortId } from "@/components/account/short-id";
import { closeTicketAction, replyTicket } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("support.metaTitle") }) };
}

export const dynamic = "force-dynamic";

function pillClass(status: string): string {
  if (status === "ANSWERED") return "acc-pill acc-pill-paid";
  if (status === "CLOSED") return "acc-pill acc-pill-refunded";
  return "acc-pill";
}

export default async function TicketDetailPage({ params }: { params: { id: string } }) {
  const user = await requireUser(`/account/tickets/${params.id}`);
  const t = await getT("support");

  const ticket = await getTicketForUser(params.id, user.id);
  if (!ticket) notFound();

  // Server Actions an die generische TicketThread-Komponente binden.
  const reply = replyTicket.bind(null, ticket.id);
  const closeAction = closeTicketAction.bind(null, ticket.id);

  return (
    <>
      <Link href="/account/tickets" className="acc-back">
        {t("thread.back")}
      </Link>
      <div className="acc-head acc-head-row">
        <div>
          <h1 className="chrome">{ticket.subject}</h1>
          {ticket.order && <p className="acc-muted">{t("thread.orderRef", { id: shortId(ticket.order.id) })}</p>}
        </div>
        <span className={pillClass(ticket.status)}>{t(`status.${ticket.status as TicketStatus}`)}</span>
      </div>

      <section className="acc-card">
        <TicketThread
          messages={ticket.messages}
          status={ticket.status}
          viewerIsStaff={false}
          reply={reply}
          closeAction={closeAction}
        />
      </section>
    </>
  );
}
