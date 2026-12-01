"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import { setStaffAccess, setUserBanned } from "@/lib/admin-actions";
import { PERMISSIONS, type Permission } from "@/lib/permissions";
import { useT } from "@/lib/i18n/client";
import ConfirmAction from "./ConfirmAction";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

type Props = {
  id: string;
  role: string;
  permissions: Permission[];
  banned: boolean;
  isSelf: boolean;
};

export default function StaffForm({ id, role, permissions, banned, isSelf }: Props) {
  const tx = useT("adminx");
  const [state, formAction] = useFormState(setStaffAccess, null);
  const [current, setCurrent] = useState(role);
  const has = new Set(permissions);

  return (
    <div className="a-action-block">
      {isSelf ? (
        <p className="a-sub">{tx("staff.selfHint")}</p>
      ) : (
        <form action={formAction} className="a-form">
          <input type="hidden" name="id" value={id} />
          <label className="a-field">
            <span>{tx("staff.role")}</span>
            <select name="role" className="a-input a-select" value={current} onChange={(e) => setCurrent(e.target.value)}>
              <option value="USER">{tx("staff.roleUser")}</option>
              <option value="STAFF">{tx("staff.roleStaff")}</option>
              <option value="ADMIN">{tx("staff.roleAdmin")}</option>
            </select>
          </label>

          <fieldset className="a-variants" disabled={current !== "STAFF"}>
            <legend>{tx("staff.permissions")}</legend>
            <small className="a-hint">
              {current === "ADMIN" ? tx("staff.permsAdminHint") : current === "STAFF" ? "" : tx("staff.permsUserHint")}
            </small>
            <div className="a-form-grid">
              {PERMISSIONS.map((p) => (
                <label className="a-check" key={p}>
                  <input type="checkbox" name="perm" value={p} defaultChecked={has.has(p)} disabled={current !== "STAFF"} />
                  <span>{tx(`perms.${p}` as "perms.products")}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="a-form-actions">
            <SubmitButton className="a-btn a-btn-primary" pendingText={tx("common.saving")}>{tx("staff.saveBtn")}</SubmitButton>
          </div>
          <FormMessage state={state} />
        </form>
      )}

      {!isSelf ? (
        <div className="a-action-block">
          {banned ? (
            <ConfirmAction
              action={setUserBanned}
              fields={{ id, banned: "false" }}
              label={tx("staff.unbanLabel")}
              question={tx("staff.unbanQ")}
              confirmLabel={tx("staff.unbanConfirm")}
              size="sm"
            />
          ) : (
            <ConfirmAction
              action={setUserBanned}
              fields={{ id, banned: "true" }}
              label={tx("staff.banLabel")}
              question={tx("staff.banQ")}
              confirmLabel={tx("staff.banConfirm")}
              variant="danger"
              size="sm"
            />
          )}
        </div>
      ) : null}
    </div>
  );
}
