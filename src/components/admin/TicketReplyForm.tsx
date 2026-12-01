"use client";

import { useFormState } from "react-dom";
import { replyTicket } from "@/lib/admin-actions";
import { useT } from "@/lib/i18n/client";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

export default function TicketReplyForm({ ticketId }: { ticketId: string }) {
  const tx = useT("adminx");
  const [state, formAction] = useFormState(replyTicket, null);
  return (
    <form action={formAction} className="a-form">
      <input type="hidden" name="ticketId" value={ticketId} />
      <label className="a-field">
        <span>{tx("tickets.replyLabel")}</span>
        <textarea name="body" className="a-input" rows={5} required maxLength={5000} placeholder={tx("tickets.replyPlaceholder")} />
      </label>
      <div className="a-form-actions">
        <SubmitButton className="a-btn a-btn-primary" pendingText={tx("tickets.sending")}>
          {tx("tickets.replyBtn")}
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
