"use client";

import { useFormState } from "react-dom";
import { toggleCoupon, deleteCoupon } from "@/lib/admin-actions";
import { useT } from "@/lib/i18n/client";
import CouponForm, { type CouponFormValues } from "./CouponForm";
import ConfirmAction from "./ConfirmAction";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

type Props = {
  id: string;
  active: boolean;
  edit: CouponFormValues;
};

export default function CouponRow({ id, active, edit }: Props) {
  const tx = useT("adminx");
  const [state, formAction] = useFormState(toggleCoupon, null);
  return (
    <div className="a-confirm">
      <div className="a-inline" style={{ flexWrap: "wrap", gap: "0.5rem" }}>
        <form action={formAction} className="a-inline">
          <input type="hidden" name="id" value={id} />
          <SubmitButton className={`a-btn a-btn-sm${active ? "" : " a-btn-primary"}`} pendingText="…">
            {active ? tx("coupons.deactivate") : tx("coupons.activate")}
          </SubmitButton>
        </form>
        <details>
          <summary className="a-btn a-btn-sm" style={{ listStyle: "none", cursor: "pointer" }}>
            {tx("coupons.editToggle")}
          </summary>
          <div className="a-card" style={{ marginTop: "0.5rem" }}>
            <CouponForm mode="edit" initial={{ ...edit, id }} />
          </div>
        </details>
        <ConfirmAction
          action={deleteCoupon}
          fields={{ id }}
          label={tx("coupons.deleteLabel")}
          question={tx("coupons.deleteQ")}
          confirmLabel={tx("coupons.deleteConfirm")}
          variant="danger"
          size="sm"
        />
      </div>
      {state && !state.ok ? <FormMessage state={state} /> : null}
    </div>
  );
}
