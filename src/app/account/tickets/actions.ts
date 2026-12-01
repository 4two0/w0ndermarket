"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { notifyNewTicket } from "@/lib/notify";
import { addMessage, closeTicket, createTicket, getTicketForUser } from "@/lib/tickets";
import type { ReplyState } from "@/components/support/TicketThread";

// Server Actions für die Support-Tickets im Kundenkonto.

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

/**
 * Neues Ticket eröffnen. Leitet bei Erfolg zum neuen Ticket weiter,
 * bei fehlenden Angaben zurück zur Liste mit Fehlerhinweis.
 */
export async function openTicket(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount%2Ftickets");

  const subject = str(formData, "subject").trim();
  const body = str(formData, "body").trim();
  const orderId = str(formData, "orderId").trim() || null;

  if (!subject || !body) {
    redirect("/account/tickets?err=missing");
  }

  const ticket = await createTicket(user.id, subject, body, orderId);

  // Benachrichtigung ist nicht kritisch – Fehler dürfen das Ticket nicht blockieren.
  try {
    await notifyNewTicket({ subject: ticket.subject, email: user.email });
  } catch {
    /* bewusst ignoriert */
  }

  revalidatePath("/account/tickets");
  redirect(`/account/tickets/${ticket.id}`);
}

/**
 * Antwort des Kunden an ein eigenes Ticket (useFormState-kompatibel).
 * Prüft Besitz und ob das Ticket noch offen ist.
 */
export async function replyTicket(ticketId: string, _state: ReplyState, formData: FormData): Promise<ReplyState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount%2Ftickets");

  const t = await getT("support");
  const body = str(formData, "body").trim();
  if (!body) return { error: t("messages.bodyMissing") };

  const ticket = await getTicketForUser(ticketId, user.id);
  if (!ticket) return { error: t("messages.notFound") };
  if (ticket.status === "CLOSED") return { error: t("messages.closed") };

  await addMessage(ticketId, user.id, false, body);
  revalidatePath(`/account/tickets/${ticketId}`);
  revalidatePath("/account/tickets");
  return { ok: true };
}

/** Eigenes Ticket schließen. */
export async function closeTicketAction(ticketId: string, _formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount%2Ftickets");

  const ticket = await getTicketForUser(ticketId, user.id);
  if (!ticket) redirect("/account/tickets");

  await closeTicket(ticketId);
  revalidatePath(`/account/tickets/${ticketId}`);
  revalidatePath("/account/tickets");
  redirect(`/account/tickets/${ticketId}`);
}
