"use client";

import { deleteFaq } from "@/lib/admin-actions";
import { useT } from "@/lib/i18n/client";
import FaqForm from "./FaqForm";
import ConfirmAction from "./ConfirmAction";

type Props = {
  id: string;
  locale: string;
  question: string;
  answer: string;
  sortOrder: number;
};

export default function FaqRow({ id, locale, question, answer, sortOrder }: Props) {
  const tx = useT("adminx");
  return (
    <li className="a-list-row" style={{ display: "block" }}>
      <div className="a-list-main">
        <b>{question}</b>
        <small style={{ whiteSpace: "pre-wrap" }}>{answer}</small>
      </div>
      <div className="a-inline" style={{ flexWrap: "wrap", gap: "0.5rem", marginTop: "0.5rem" }}>
        <details>
          <summary className="a-btn a-btn-sm" style={{ listStyle: "none", cursor: "pointer" }}>{tx("common.edit")}</summary>
          <div className="a-card" style={{ marginTop: "0.5rem" }}>
            <FaqForm mode="edit" locale={locale} id={id} question={question} answer={answer} sortOrder={sortOrder} />
          </div>
        </details>
        <ConfirmAction
          action={deleteFaq}
          fields={{ id }}
          label={tx("faq.deleteLabel")}
          question={tx("faq.deleteQ")}
          confirmLabel={tx("faq.deleteConfirm")}
          variant="danger"
          size="sm"
        />
      </div>
    </li>
  );
}
