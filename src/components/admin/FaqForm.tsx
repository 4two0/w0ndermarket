"use client";

import { useFormState } from "react-dom";
import { createFaq, updateFaq } from "@/lib/admin-actions";
import { useT } from "@/lib/i18n/client";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

type Props = {
  mode: "create" | "edit";
  locale: string;
  id?: string;
  question?: string;
  answer?: string;
  sortOrder?: number;
};

export default function FaqForm({ mode, locale, id, question = "", answer = "", sortOrder = 0 }: Props) {
  const tx = useT("adminx");
  const [state, formAction] = useFormState(mode === "create" ? createFaq : updateFaq, null);
  return (
    <form action={formAction} className="a-form">
      <input type="hidden" name="locale" value={locale} />
      {mode === "edit" && id ? <input type="hidden" name="id" value={id} /> : null}
      <div className="a-form-grid">
        <label className="a-field a-span-2">
          <span>{tx("faq.question")}</span>
          <input name="question" className="a-input" defaultValue={question} required maxLength={300} />
        </label>
        <label className="a-field a-span-2">
          <span>{tx("faq.answer")}</span>
          <textarea name="answer" className="a-input" rows={4} defaultValue={answer} required maxLength={5000} />
        </label>
        <label className="a-field">
          <span>{tx("faq.sortOrder")}</span>
          <input name="sortOrder" type="number" step={1} className="a-input a-num" defaultValue={sortOrder} />
        </label>
      </div>
      <div className="a-form-actions">
        <SubmitButton className="a-btn a-btn-primary" pendingText={mode === "create" ? tx("common.creating") : tx("common.saving")}>
          {mode === "create" ? tx("faq.addBtn") : tx("faq.saveBtn")}
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
