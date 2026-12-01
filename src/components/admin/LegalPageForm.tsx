"use client";

import { useFormState } from "react-dom";
import { savePage } from "@/lib/admin-actions";
import { useT } from "@/lib/i18n/client";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

type Props = {
  slug: string;
  locale: string;
  heading: string;
  title: string;
  content: string;
  updatedLabel: string | null;
};

export default function LegalPageForm({ slug, locale, heading, title, content, updatedLabel }: Props) {
  const tx = useT("adminx");
  const [state, formAction] = useFormState(savePage, null);
  return (
    <section className="a-card">
      <div className="a-card-head">
        <h2>{heading}</h2>
        <small className="a-muted">{updatedLabel ?? tx("pages.notYet")}</small>
      </div>
      <form action={formAction} className="a-form">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="locale" value={locale} />
        <label className="a-field">
          <span>{tx("pages.pageTitle")}</span>
          <input name="title" className="a-input" defaultValue={title} required maxLength={200} />
        </label>
        <label className="a-field">
          <span>{tx("pages.content")}</span>
          <textarea name="content" className="a-input" rows={12} defaultValue={content} maxLength={50000} />
          <small className="a-hint">{tx("pages.contentHint")}</small>
        </label>
        <div className="a-form-actions">
          <SubmitButton className="a-btn a-btn-primary" pendingText={tx("common.saving")}>
            {tx("pages.saveBtn")}
          </SubmitButton>
        </div>
        <FormMessage state={state} />
      </form>
    </section>
  );
}
