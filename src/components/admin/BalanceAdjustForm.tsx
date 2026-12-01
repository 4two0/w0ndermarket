"use client";

import { useFormState } from "react-dom";
import { adjustUserBalance } from "@/lib/admin-actions";
import { useFormat, useT } from "@/lib/i18n/client";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

/** Guthaben eines Nutzers manuell anpassen (positiv = gutschreiben, negativ = abziehen). */
export default function BalanceAdjustForm({ id, balanceCents }: { id: string; balanceCents: number }) {
  const tx = useT("adminx");
  const { eur } = useFormat();
  const [state, formAction] = useFormState(adjustUserBalance, null);
  return (
    <div className="a-action-block">
      <h3>{tx("balance.title")}</h3>
      <p className="a-sub">{tx("balance.current", { amount: eur(balanceCents) })}</p>
      <form action={formAction} className="a-form">
        <input type="hidden" name="id" value={id} />
        <label className="a-field">
          <span>{tx("balance.amount")}</span>
          <div className="a-input-affix">
            <input name="amount" className="a-input a-num" inputMode="decimal" pattern="-?\d{1,7}([.,]\d{1,2})?" required placeholder="0,00" />
            <span aria-hidden="true">€</span>
          </div>
          <small className="a-hint">{tx("balance.amountHint")}</small>
        </label>
        <label className="a-field">
          <span>{tx("balance.note")}</span>
          <input name="note" className="a-input" maxLength={300} placeholder={tx("balance.notePlaceholder")} />
        </label>
        <div className="a-form-actions">
          <SubmitButton className="a-btn a-btn-primary" pendingText={tx("balance.booking")}>{tx("balance.saveBtn")}</SubmitButton>
        </div>
        <FormMessage state={state} />
      </form>
    </div>
  );
}
