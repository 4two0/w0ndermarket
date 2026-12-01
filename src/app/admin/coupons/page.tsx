import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { getFormat, getT } from "@/lib/i18n/server";
import { centsToInput } from "@/components/admin/utils";
import CouponForm, { EMPTY_COUPON, type CouponFormValues } from "@/components/admin/CouponForm";
import CouponRow from "@/components/admin/CouponRow";

const num = (chunks: string) => <span className="a-num">{chunks}</span>;

/** Date → "YYYY-MM-DD" in Ortszeit (für <input type="date">). */
function toDateInput(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default async function AdminCoupons() {
  await requirePermission("coupons");
  const [tx, fmt] = await Promise.all([getT("adminx"), getFormat()]);

  const coupons = await db.coupon.findMany({ orderBy: [{ active: "desc" }, { createdAt: "desc" }] });

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <h1 className="a-title">{tx("coupons.title")}</h1>
          <p className="a-sub">{tx.rich("coupons.sub", { num }, { count: coupons.length })}</p>
        </div>
      </header>

      <section className="a-card">
        <div className="a-card-head">
          <h2>{tx("coupons.newTitle")}</h2>
        </div>
        <CouponForm mode="create" initial={EMPTY_COUPON} />
      </section>

      <section className="a-card a-card-flush">
        {coupons.length === 0 ? (
          <p className="a-empty">{tx("coupons.empty")}</p>
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>{tx("coupons.code")}</th>
                  <th>{tx("coupons.value")}</th>
                  <th className="r">{tx("coupons.minOrder")}</th>
                  <th className="r">{tx("coupons.used")}</th>
                  <th>{tx("coupons.validUntil")}</th>
                  <th>{tx("common.status")}</th>
                  <th>{tx("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => {
                  const edit: CouponFormValues = {
                    id: c.id,
                    code: c.code,
                    type: c.amountOffCents != null ? "amount" : "percent",
                    percentOff: c.percentOff != null ? String(c.percentOff) : "",
                    amountOff: c.amountOffCents != null ? centsToInput(c.amountOffCents) : "",
                    minOrder: c.minOrderCents > 0 ? centsToInput(c.minOrderCents) : "",
                    maxUses: c.maxUses != null ? String(c.maxUses) : "",
                    validUntil: c.validUntil ? toDateInput(c.validUntil) : "",
                    active: c.active,
                  };
                  const value = c.amountOffCents != null ? fmt.eur(c.amountOffCents) : `${c.percentOff ?? 0} %`;
                  const usage = c.maxUses != null ? `${c.usedCount} / ${c.maxUses}` : `${c.usedCount} (${tx("coupons.unlimited")})`;
                  return (
                    <tr key={c.id}>
                      <td><code className="a-mono"><b>{c.code}</b></code></td>
                      <td className="a-nowrap">{value}</td>
                      <td className="r a-num a-nowrap">{c.minOrderCents > 0 ? fmt.eur(c.minOrderCents) : tx("common.none")}</td>
                      <td className="r a-num a-nowrap">{usage}</td>
                      <td className="a-nowrap a-num">{c.validUntil ? fmt.date(c.validUntil) : tx("coupons.noExpiry")}</td>
                      <td>
                        {c.active
                          ? <span className="a-badge a-badge-good">{tx("common.active")}</span>
                          : <span className="a-badge">{tx("common.inactive")}</span>}
                      </td>
                      <td><CouponRow id={c.id} active={c.active} edit={edit} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
