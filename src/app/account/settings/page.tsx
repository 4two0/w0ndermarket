import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import ProfileForm from "@/components/account/ProfileForm";
import PasswordForm from "@/components/account/PasswordForm";

export const metadata: Metadata = { title: "Einstellungen – w0nder.Market" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser("/account/settings");

  return (
    <>
      <div className="acc-head">
        <h1 className="chrome">Einstellungen</h1>
        <p className="acc-muted">Konto erstellt am {formatDate(user.createdAt)}.</p>
      </div>
      <div className="acc-settings">
        <section className="acc-card">
          <h2 className="acc-h2">Profil</h2>
          <ProfileForm name={user.name ?? ""} email={user.email} />
        </section>
        <section className="acc-card">
          <h2 className="acc-h2">Passwort ändern</h2>
          <PasswordForm />
        </section>
      </div>
    </>
  );
}
