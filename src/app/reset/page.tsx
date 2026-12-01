import type { Metadata } from "next";
import Link from "next/link";
import "@/styles/account.css";
import { getT } from "@/lib/i18n/server";
import AuthShell from "@/components/account/AuthShell";
import ResetForm from "@/components/auth/ResetForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("social.reset.metaTitle") }) };
}
export const dynamic = "force-dynamic";

// /reset?token=... – neues Passwort setzen. Der Token wird erst beim Absenden
// (in der Server Action) atomar verbraucht; hier wird nur das Vorhandensein geprüft.
export default async function ResetPage({
  searchParams,
}: {
  searchParams: { token?: string | string[] };
}) {
  const token = typeof searchParams.token === "string" ? searchParams.token : "";
  const t = await getT("social");

  if (!token) {
    return (
      <AuthShell
        title={t("reset.title")}
        subtitle={t("reset.subtitle")}
        footer={<Link href="/forgot">{t("reset.requestNew")}</Link>}
      >
        <p className="acc-alert acc-alert-error" role="alert">
          {t("reset.missingToken")}
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t("reset.title")}
      subtitle={t("reset.subtitle")}
      footer={<Link href="/login">{t("reset.toLogin")}</Link>}
    >
      <ResetForm token={token} />
    </AuthShell>
  );
}
