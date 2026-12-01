import type { Metadata } from "next";
import Link from "next/link";
import "@/styles/account.css";
import { getT } from "@/lib/i18n/server";
import AuthShell from "@/components/account/AuthShell";
import ForgotForm from "@/components/auth/ForgotForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("social.forgot.metaTitle") }) };
}
export const dynamic = "force-dynamic";

// /forgot – Passwort-Reset anfordern (keine User-Enumeration, siehe Server Action).
export default async function ForgotPage() {
  const t = await getT("social");
  return (
    <AuthShell
      title={t("forgot.title")}
      subtitle={t("forgot.subtitle")}
      footer={<Link href="/login">{t("forgot.backToLogin")}</Link>}
    >
      <ForgotForm />
    </AuthShell>
  );
}
