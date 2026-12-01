import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";

// Server Component: Hinweis "Bitte bestätige deine E-Mail", wenn der aktuelle User
// noch keine bestätigte E-Mail hat UND kein reines Discord-Konto ist (die haben eine
// durch Discord bereits verifizierte Adresse). Rendert sonst nichts.
export default async function VerifyBanner() {
  const user = await getCurrentUser();
  if (!user) return null;
  if (user.emailVerifiedAt) return null;
  // Reine Discord-Konten (kein Passwort, aber verifiziert via Discord) nicht nerven.
  if (!user.passwordHash && user.discordVerifiedAt) return null;

  const t = await getT("social");
  // Inline-Styles, da hierfür keine globale CSS-Klasse existiert.
  return (
    <div
      role="status"
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        padding: "10px 16px",
        background: "rgba(234,179,8,.12)",
        borderBottom: "1px solid rgba(234,179,8,.35)",
        color: "#eab308",
        fontSize: 14,
        textAlign: "center",
      }}
    >
      <span>{t("banner.text")}</span>
      <Link href="/account/settings" style={{ color: "#fbbf24", fontWeight: 600 }}>
        {t("banner.action")}
      </Link>
    </div>
  );
}
