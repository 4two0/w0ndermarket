import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getFormat, getT } from "@/lib/i18n/server";
import ProfileForm from "@/components/account/ProfileForm";
import PasswordForm from "@/components/account/PasswordForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("account.settings.metaTitle") }) };
}

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [user, t, fmt] = await Promise.all([requireUser("/account/settings"), getT("account"), getFormat()]);

  return (
    <>
      <div className="acc-head">
        <h1 className="chrome">{t("settings.title")}</h1>
        <p className="acc-muted">{t("settings.created", { date: fmt.date(user.createdAt) })}</p>
      </div>
      <div className="acc-settings">
        <section className="acc-card">
          <h2 className="acc-h2">{t("settings.profile")}</h2>
          <ProfileForm name={user.name ?? ""} email={user.email} />
        </section>
        <section className="acc-card">
          <h2 className="acc-h2">{t("settings.changePassword")}</h2>
          <PasswordForm />
        </section>
      </div>
    </>
  );
}
