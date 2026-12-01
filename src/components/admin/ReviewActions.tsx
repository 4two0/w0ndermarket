"use client";

import { useFormState } from "react-dom";
import { setReviewApproved, deleteReview } from "@/lib/admin-actions";
import { useT } from "@/lib/i18n/client";
import ConfirmAction from "./ConfirmAction";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

export default function ReviewActions({ id, approved }: { id: string; approved: boolean }) {
  const tx = useT("adminx");
  const [state, formAction] = useFormState(setReviewApproved, null);
  return (
    <div className="a-confirm">
      <div className="a-inline" style={{ flexWrap: "wrap", gap: "0.5rem" }}>
        <form action={formAction} className="a-inline">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="approved" value={approved ? "false" : "true"} />
          <SubmitButton className={`a-btn a-btn-sm${approved ? "" : " a-btn-primary"}`} pendingText="…">
            {approved ? tx("reviews.unapprove") : tx("reviews.approve")}
          </SubmitButton>
        </form>
        <ConfirmAction
          action={deleteReview}
          fields={{ id }}
          label={tx("reviews.deleteLabel")}
          question={tx("reviews.deleteQ")}
          confirmLabel={tx("reviews.deleteConfirm")}
          variant="danger"
          size="sm"
        />
      </div>
      {state && !state.ok ? <FormMessage state={state} /> : null}
    </div>
  );
}
