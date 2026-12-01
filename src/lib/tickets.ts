import "server-only";
import { db } from "./db";

// Kern-Helfer für Support-Tickets. Enthält die Ownership-Prüfung (ein User sieht und
// beantwortet nur seine eigenen Tickets) und die Staff-Sicht für die Admin-Oberfläche.
//
// Status-Regeln:
//   - User-Antwort   → "OPEN"     (Ticket wartet wieder auf das Team)
//   - Staff-Antwort  → "ANSWERED" (Kunde hat eine Antwort erhalten)
//   - Schließen      → "CLOSED"
// updatedAt wird bei jeder Änderung automatisch aktualisiert (@updatedAt).

export type TicketStatus = "OPEN" | "ANSWERED" | "CLOSED";

const MAX_SUBJECT = 120;
const MAX_BODY = 4000;

/** Prüft, ob eine Bestellung dem User gehört (für optionale Verknüpfung am Ticket). */
async function orderBelongsToUser(orderId: string, userId: string): Promise<boolean> {
  const order = await db.order.findUnique({ where: { id: orderId }, select: { userId: true } });
  return !!order && order.userId === userId;
}

/**
 * Neues Ticket samt erster Nachricht anlegen. Status "OPEN".
 * orderId wird nur gesetzt, wenn die Bestellung wirklich dem User gehört.
 */
export async function createTicket(
  userId: string,
  subject: string,
  body: string,
  orderId?: string | null
) {
  const cleanSubject = subject.trim().slice(0, MAX_SUBJECT);
  const cleanBody = body.trim().slice(0, MAX_BODY);

  const linkOrder = orderId && (await orderBelongsToUser(orderId, userId)) ? orderId : null;

  return db.ticket.create({
    data: {
      userId,
      orderId: linkOrder,
      subject: cleanSubject,
      status: "OPEN",
      messages: {
        create: { authorId: userId, isStaff: false, body: cleanBody },
      },
    },
  });
}

/**
 * Nachricht an ein Ticket anhängen und den Status entsprechend setzen.
 * Gibt die neue Nachricht zurück.
 */
export async function addMessage(ticketId: string, authorId: string, isStaff: boolean, body: string) {
  const cleanBody = body.trim().slice(0, MAX_BODY);
  const nextStatus: TicketStatus = isStaff ? "ANSWERED" : "OPEN";

  const [message] = await db.$transaction([
    db.ticketMessage.create({
      data: { ticketId, authorId, isStaff, body: cleanBody },
    }),
    db.ticket.update({
      where: { id: ticketId },
      data: { status: nextStatus },
    }),
  ]);

  return message;
}

/** Ticket schließen (Status "CLOSED"). */
export async function closeTicket(ticketId: string) {
  return db.ticket.update({ where: { id: ticketId }, data: { status: "CLOSED" } });
}

/** Alle Tickets eines Users, neueste Aktivität zuerst. */
export async function listUserTickets(userId: string) {
  return db.ticket.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      subject: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { messages: true } },
    },
  });
}

/**
 * Ein Ticket mit allen Nachrichten – nur wenn es dem User gehört.
 * Gibt null zurück, wenn es nicht existiert oder einem anderen User gehört
 * (Grundlage für die 404-Behandlung in der Kontoansicht).
 */
export async function getTicketForUser(ticketId: string, userId: string) {
  const ticket = await db.ticket.findUnique({
    where: { id: ticketId },
    include: {
      messages: { orderBy: { createdAt: "asc" } },
      order: { select: { id: true } },
    },
  });
  if (!ticket || ticket.userId !== userId) return null;
  return ticket;
}

// ---------- Staff-Sicht (Admin-Ticketseite) ----------

/** Alle Tickets für die Admin-Übersicht, optional nach Status gefiltert. */
export async function listAllTickets(status?: TicketStatus) {
  return db.ticket.findMany({
    where: status ? { status } : undefined,
    orderBy: { updatedAt: "desc" },
    include: {
      user: { select: { id: true, email: true, name: true } },
      _count: { select: { messages: true } },
    },
  });
}

/** Ein Ticket mit Nachrichten und User-Infos für die Admin-Ansicht. */
export async function getTicket(ticketId: string) {
  return db.ticket.findUnique({
    where: { id: ticketId },
    include: {
      messages: { orderBy: { createdAt: "asc" } },
      user: { select: { id: true, email: true, name: true } },
      order: { select: { id: true } },
    },
  });
}
