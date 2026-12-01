"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import { createCoupon, updateCoupon } from "@/lib/admin-actions";
import { useT } from "@/lib/i18n/client";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

export type CouponFormValues = {
  id?: string;
  code: string;
  type: "percent" | "amount";
  percentOff: string;
  amountOff: string;
  minOrder: string;
  maxUses: string;
  validUntil: string;
  active: boolean;
};

export const EMPTY_COUPON: CouponFormValues = {
  code: "",
  type: "percent",
  percentOff: "",
  amountOff: "",
  minOrder: "",
  maxUses: "",
  validUntil: "",
  active: true,
};

export default function CouponForm({ mode, initial }: { mode: "create" | "edit"; initial: CouponFormValues }) {
  const tx = useT("adminx");
  const [state, formAction] = useFormState(mode === "create" ? createCoupon : updateCoupon, null);
  const [type, setType] = useState<"percent" | "amount">(initial.type);

  return (
    <form action={formAction} className="a-form">
      {mode === "edit" && initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}
      <div className="a-form-grid">
        <label className="a-field">
          <span>{tx("coupons.code")}</span>
          <input
            name="code"
            className="a-input a-mono"
            defaultValue={initial.code}
            required
            maxLength={40}
            pattern="[A-Za-z0-9-]{2,40}"
            autoComplete="off"
            spellCheck={false}
            style={{ textTransform: "uppercase" }}
          />
          <small className="a-hint">{tx("coupons.codeHint")}</small>
        </label>

        <label className="a-field">
          <span>{tx("coupons.type")}</span>
          <select name="type" className="a-input a-select" value={type} onChange={(e) => setType(e.target.value as "percent" | "amount")}>
            <option value="percent">{tx("coupons.typePercent")}</option>
            <option value="amount">{tx("coupons.typeAmount")}</option>
          </select>
        </label>

        {type === "percent" ? (
          <label className="a-field">
            <span>{tx("coupons.percentOff")}</span>
            <input name="percentOff" type="number" min={1} max={100} step={1} className="a-input a-num" defaultValue={initial.percentOff} inputMode="numeric" />
          </label>
        ) : (
          <label className="a-field">
            <span>{tx("coupons.amountOff")}</span>
            <div className="a-input-affix">
              <input name="amountOff" className="a-input a-num" defaultValue={initial.amountOff} inputMode="decimal" pattern="\d{1,7}([.,]\d{1,2})?" />
              <span aria-hidden="true">€</span>
            </div>
          </label>
        )}

        <label className="a-field">
          <span>{tx("coupons.minOrder")}</span>
          <div className="a-input-affix">
            <input name="minOrder" className="a-input a-num" defaultValue={initial.minOrder} inputMode="decimal" pattern="\d{1,7}([.,]\d{1,2})?" placeholder="0" />
            <span aria-hidden="true">€</span>
          </div>
        </label>

        <label className="a-field">
          <span>{tx("coupons.maxUses")}</span>
          <input name="maxUses" type="number" min={1} step={1} className="a-input a-num" defaultValue={initial.maxUses} inputMode="numeric" />
          <small className="a-hint">{tx("coupons.maxUsesHint")}</small>
        </label>

        <label className="a-field">
          <span>{tx("coupons.validUntil")}</span>
          <input name="validUntil" type="date" className="a-input" defaultValue={initial.validUntil} />
        </label>

        <label className="a-check a-span-2">
          <input name="active" type="checkbox" defaultChecked={initial.active} />
          <span>{tx("coupons.active")}</span>
        </label>
      </div>

      <div className="a-form-actions">
        <SubmitButton className="a-btn a-btn-primary" pendingText={mode === "create" ? tx("common.creating") : tx("common.saving")}>
          {mode === "create" ? tx("coupons.createBtn") : tx("coupons.saveBtn")}
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
