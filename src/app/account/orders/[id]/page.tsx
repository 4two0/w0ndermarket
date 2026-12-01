import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getDurationLabel, getFormat, getT } from "@/lib/i18n/server";
import CopyKey from "@/components/account/CopyKey";
import StatusPill from "@/components/account/StatusPill";
import { shortId } from "@/components/account/short-id";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("account.order.metaTitle") }) };
}

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({ params }: { params: { id: string } }) {
  const user = await requireUser(`/account/orders/${params.id}`);

  const [order, t, tc, fmt, durationLabel] = await Promise.all([
    db.order.findUnique({
      where: { id: params.id },
      include: {
        items: {
          orderBy: { id: "asc" },
          include: { key: { select: { value: true } } },
        },
      },
    }),
    getT("account"),
    getT("common"),
    getFormat(),
    getDurationLabel(),
  ]);

  if (!order || order.userId !== user.id) notFound();

  const refunded = order.status === "REFUNDED";

  return (
    <>
      <Link href="/account/orders" className="acc-back">
        {t("order.back")}
      </Link>
      <div className="acc-head acc-head-row">
        <div>
          <h1 className="chrome">{t("order.title", { id: shortId(order.id) })}</h1>
          <p className="acc-muted">{fmt.dateTime(order.createdAt)}</p>
        </div>
        <StatusPill status={order.status} />
      </div>

      {refunded && <p className="acc-alert acc-alert-warn">{t("order.refunded")}</p>}

      <section className="acc-card">
        <h2 className="acc-h2">{t("order.items")}</h2>
        <ul className="acc-items">
          {order.items.map((item, i) => (
            <li key={item.id} className="acc-item">
              <div className="acc-item-head">
                <span>
                  <span className="acc-muted">{i + 1}.</span> {item.title}{" "}
                  <span className="acc-duration">{durationLabel(item.duration)}</span>
                </span>
                <span className="acc-amount">{fmt.eur(item.unitCents)}</span>
              </div>
              {refunded ? (
                <div className="acc-key acc-key-hidden">
                  <code>••••••••••••</code>
                </div>
              ) : item.key ? (
                <CopyKey value={item.key.value} />
              ) : (
                <p className="acc-muted acc-small">{t("order.keyPending")}</p>
              )}
            </li>
          ))}
        </ul>
        <div className="acc-total">
          <span className="acc-muted">{tc("total")}</span>
          <b>{fmt.eur(order.totalCents)}</b>
        </div>
        <p className="acc-muted acc-small">{t("order.billingEmail", { email: order.email })}</p>
      </section>
    </>
  );
}
