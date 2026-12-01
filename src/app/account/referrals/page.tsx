import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getFormat, getT } from "@/lib/i18n/server";
import { getInt, SETTING_KEYS } from "@/lib/settings";
import { ensureReferralCode, getReferralStats } from "@/lib/referral";
import { appUrl } from "@/lib/mailer";
import CopyKey from "@/components/account/CopyKey";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("wallet.referrals.metaTitle") }) };
}

export const dynamic = "force-dynamic";

export default async function ReferralsPage() {
  const user = await requireUser("/account/referrals");
  const [code, stats, rewardCents, friendCents, t, fmt] = await Promise.all([
    ensureReferralCode(user.id),
    getReferralStats(user.id),
    getInt(SETTING_KEYS.referralRewardCents),
    getInt(SETTING_KEYS.referralFriendCents),
    getT("wallet"),
    getFormat(),
  ]);

  const link = `${appUrl()}/?ref=${encodeURIComponent(code)}`;

  return (
    <>
      <div className="acc-head">
        <h1 className="chrome">{t("referrals.title")}</h1>
        <p className="acc-muted">{t("referrals.intro")}</p>
      </div>

      <section className="acc-card">
        <h2 className="acc-h2">{t("referrals.yourCode")}</h2>
        <CopyKey value={code} />
        <h2 className="acc-h2" style={{ marginTop: 18 }}>
          {t("referrals.yourLink")}
        </h2>
        <CopyKey value={link} />
      </section>

      <section className="acc-stats" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>
        <div className="acc-stat">
          <b>{fmt.number(stats.invited)}</b>
          <span>{t("referrals.statInvited")}</span>
        </div>
        <div className="acc-stat">
          <b>{fmt.eur(stats.earnedCents)}</b>
          <span>{t("referrals.statEarned")}</span>
        </div>
      </section>

      <section className="acc-card">
        <h2 className="acc-h2">{t("referrals.howTitle")}</h2>
        <ul className="acc-muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8 }}>
          {rewardCents > 0 && <li>{t("referrals.howReward", { amount: fmt.eur(rewardCents) })}</li>}
          {friendCents > 0 && <li>{t("referrals.howFriend", { amount: fmt.eur(friendCents) })}</li>}
          {rewardCents <= 0 && friendCents <= 0 && <li>{t("referrals.howGeneric")}</li>}
        </ul>
      </section>
    </>
  );
}
