import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getFormat, getT } from "@/lib/i18n/server";
import ProfileForm from "@/components/account/ProfileForm";
import PasswordForm from "@/components/account/PasswordForm";
import DiscordSection from "@/components/auth/DiscordSection";
import SetPasswordForm from "@/components/auth/SetPasswordForm";
import VerifyStatus from "@/components/auth/VerifyStatus";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("account.settings.metaTitle") }) };
}

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [user, t, tSocial, fmt] = await Promise.all([
    requireUser("/account/settings"),
    getT("account"),
    getT("social"),
    getFormat(),
  ]);

  // Reine Discord-Konten haben (noch) kein Passwort → "Passwort festlegen" statt "ändern".
  const hasPassword = !!user.passwordHash;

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
          <h2 className="acc-h2">{tSocial("account.verifyTitle")}</h2>
          <VerifyStatus verified={!!user.emailVerifiedAt} />
        </section>

        {hasPassword ? (
          <section className="acc-card">
            <h2 className="acc-h2">{t("settings.changePassword")}</h2>
            <PasswordForm />
          </section>
        ) : (
          <section className="acc-card">
            <h2 className="acc-h2">{tSocial("setPassword.title")}</h2>
            <SetPasswordForm />
          </section>
        )}

        <section className="acc-card">
          <h2 className="acc-h2">{tSocial("account.discordTitle")}</h2>
          <DiscordSection linked={!!user.discordId} username={user.discordUsername} />
        </section>
      </div>
    </>
  );
}
