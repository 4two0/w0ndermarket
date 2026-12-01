import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getFormat, getT } from "@/lib/i18n/server";
import { getBalance, listTransactions, type BalanceTxType } from "@/lib/balance";
import { MIN_TOPUP_CENTS } from "@/lib/post-purchase";
import TopUpForm from "./TopUpForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("wallet.balance.metaTitle") }) };
}

export const dynamic = "force-dynamic";

const KNOWN_TYPES: BalanceTxType[] = ["TOPUP", "PURCHASE", "REFERRAL", "ADMIN", "REFUND"];

export default async function BalancePage() {
  const user = await requireUser("/account/balance");
  const [balanceCents, transactions, t, fmt] = await Promise.all([
    getBalance(user.id),
    listTransactions(user.id),
    getT("wallet"),
    getFormat(),
  ]);

  const typeLabel = (type: string): string =>
    (KNOWN_TYPES as string[]).includes(type) ? t(`balance.types.${type as BalanceTxType}`) : type;

  return (
    <>
      <div className="acc-head">
        <h1 className="chrome">{t("balance.title")}</h1>
        <p className="acc-muted">{t("balance.intro")}</p>
      </div>

      <section className="acc-stats" style={{ gridTemplateColumns: "1fr" }}>
        <div className="acc-stat">
          <b>{fmt.eur(balanceCents)}</b>
          <span>{t("balance.current")}</span>
        </div>
      </section>

      <section className="acc-card">
        <h2 className="acc-h2">{t("balance.topUpTitle")}</h2>
        <p className="acc-muted acc-small" style={{ marginBottom: 14 }}>
          {t("balance.topUpIntro")}
        </p>
        <TopUpForm minCents={MIN_TOPUP_CENTS} />
      </section>

      <section className="acc-card">
        <h2 className="acc-h2">{t("balance.historyTitle")}</h2>
        {transactions.length === 0 ? (
          <p className="acc-empty">{t("balance.empty")}</p>
        ) : (
          <ul className="acc-orders">
            {transactions.map((tx) => {
              const positive = tx.amountCents >= 0;
              return (
                <li key={tx.id}>
                  <div className="acc-order">
                    <div className="acc-order-main">
                      <b>{typeLabel(tx.type)}</b>
                      <span className="acc-muted">
                        {fmt.dateTime(tx.createdAt)}
                        {tx.note ? ` · ${tx.note}` : ""}
                      </span>
                    </div>
                    <div className="acc-order-side">
                      <span
                        className="acc-amount"
                        style={{ color: positive ? "var(--good)" : "var(--fg)" }}
                      >
                        {positive ? "+" : "−"}
                        {fmt.eur(Math.abs(tx.amountCents))}
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
