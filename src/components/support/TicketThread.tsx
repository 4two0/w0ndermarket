"use client";

import { useFormState } from "react-dom";
import { useFormat, useT } from "@/lib/i18n/client";
import SubmitButton from "@/components/account/SubmitButton";

// Ticket-Verlauf samt Antwortfeld. Wird SOWOHL von der Kontoseite als auch von der
// Admin-Ticketseite benutzt – die Props sind daher bewusst generisch gehalten und es
// wird kein admin-spezifischer Code importiert. Die aufrufende Seite reicht die
// Server Actions (Antwort / Schließen) herein.

export type ReplyState = { ok?: boolean; error?: string };

export type ThreadMessage = {
  id: string;
  isStaff: boolean;
  body: string;
  createdAt: Date;
};

export default function TicketThread({
  messages,
  status,
  viewerIsStaff,
  reply,
  closeAction,
}: {
  messages: ThreadMessage[];
  status: string;
  /** true, wenn die Ansicht im Admin-/Staff-Kontext läuft. */
  viewerIsStaff: boolean;
  /** useFormState-kompatible Server Action zum Antworten. */
  reply: (state: ReplyState, formData: FormData) => Promise<ReplyState>;
  /** Optionale Server Action zum Schließen des Tickets. */
  closeAction?: (formData: FormData) => void | Promise<void>;
}) {
  const t = useT("support");
  const fmt = useFormat();
  const [state, formAction] = useFormState(reply, {} as ReplyState);

  const closed = status === "CLOSED";

  return (
    <div className="st-thread">
      <ol className="st-messages">
        {messages.map((m) => {
          // "mine" = die Nachricht stammt von derselben Seite wie der Betrachter.
          const mine = m.isStaff === viewerIsStaff;
          const author = m.isStaff ? t("thread.staff") : t("thread.customer");
          return (
            <li key={m.id} className={`st-msg ${mine ? "st-msg-mine" : "st-msg-other"}`}>
              <div className="st-msg-meta">
                <span className="st-msg-author">{author}</span>
                <time dateTime={new Date(m.createdAt).toISOString()}>{fmt.dateTime(m.createdAt)}</time>
              </div>
              <p className="st-msg-body">{m.body}</p>
            </li>
          );
        })}
      </ol>

      {closed ? (
        <p className="acc-alert acc-alert-warn" role="status">
          {t("thread.closedNote")}
        </p>
      ) : (
        <form action={formAction} className="st-reply">
          {state.error && (
            <p className="acc-alert acc-alert-error" role="alert">
              {state.error}
            </p>
          )}
          <label className="acc-field">
            <span>{t("thread.replyLabel")}</span>
            <textarea
              name="body"
              className="st-textarea"
              rows={4}
              required
              maxLength={4000}
              placeholder={t("thread.replyPlaceholder")}
            />
          </label>
          <div className="st-reply-actions">
            <SubmitButton pendingText={t("thread.sending")} className="btn-primary acc-btn-inline">
              {t("thread.send")}
            </SubmitButton>
            {closeAction && (
              <button type="submit" formAction={closeAction} className="iconbtn st-close">
                {t("thread.close")}
              </button>
            )}
          </div>
        </form>
      )}

      <style>{`
        .st-thread { display: flex; flex-direction: column; gap: 16px; }
        .st-messages { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
        .st-msg {
          border: 1px solid var(--line); border-radius: 12px; padding: 10px 13px;
          background: var(--surface); max-width: 88%;
        }
        .st-msg-mine { align-self: flex-end; border-color: var(--accent); background: rgba(59,130,246,.10); }
        .st-msg-other { align-self: flex-start; }
        .st-msg-meta {
          display: flex; justify-content: space-between; gap: 12px;
          font-size: .74rem; color: var(--muted); margin-bottom: 4px; flex-wrap: wrap;
        }
        .st-msg-author { font-weight: 700; color: var(--fg); }
        .st-msg-body { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.5; }
        .st-reply { display: flex; flex-direction: column; gap: 10px; }
        .st-textarea {
          width: 100%; background: var(--bg); color: var(--fg);
          border: 1px solid var(--line); border-radius: 10px;
          padding: 11px 13px; font: inherit; font-size: 1rem; resize: vertical; min-height: 92px;
        }
        .st-textarea:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px rgba(59,130,246,.25); }
        .st-reply-actions { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
        .st-close { color: var(--muted); }
      `}</style>
    </div>
  );
}
