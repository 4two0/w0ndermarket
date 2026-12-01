import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import "@/styles/account.css";
import { getCurrentUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { isDiscordLoginEnabled } from "@/lib/discord";
import AuthShell from "@/components/account/AuthShell";
import RegisterForm from "@/components/account/RegisterForm";
import DiscordLoginButton from "@/components/auth/DiscordLoginButton";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("auth.register.metaTitle") }) };
}
export const dynamic = "force-dynamic";

function safeNext(raw: string | string[] | undefined): string {
  const v = typeof raw === "string" ? raw : "";
  if (!v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\")) return "/account";
  if (/^\/(login|register|logout)(\/|\?|$)/.test(v)) return "/account";
  return v;
}

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: { next?: string | string[]; error?: string | string[]; ref?: string | string[] };
}) {
  const next = safeNext(searchParams.next);
  const user = await getCurrentUser();
  if (user) redirect(next);
  const [t, tSocial, discordEnabled] = await Promise.all([
    getT("auth"),
    getT("social"),
    isDiscordLoginEnabled(),
  ]);

  const hasError = (typeof searchParams.error === "string" ? searchParams.error : "") === "discord";
  const refCode =
    typeof searchParams.ref === "string" ? searchParams.ref.trim().replace(/[^A-Za-z0-9]/g, "").slice(0, 32) : "";
  const loginHref = next === "/account" ? "/login" : `/login?next=${encodeURIComponent(next)}`;

  return (
    <AuthShell
      title={t("register.title")}
      subtitle={t("register.subtitle")}
      footer={
        <>
          {t("register.hasAccount")} <Link href={loginHref}>{t("register.loginLink")}</Link>
        </>
      }
    >
      {hasError && (
        <p className="acc-alert acc-alert-error" role="alert">
          {tSocial("discord.failed")}
        </p>
      )}
      {refCode && (
        <p className="acc-alert acc-alert-ok" role="status">
          Du wurdest eingeladen – dein Empfehlungscode <b className="acc-mono">{refCode.toUpperCase()}</b> wird
          bei der Registrierung übernommen.
        </p>
      )}
      <RegisterForm next={next} refCode={refCode} />
      {discordEnabled && <DiscordLoginButton />}
    </AuthShell>
  );
}
