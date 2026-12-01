import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import "@/styles/account.css";
import { getCurrentUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import AuthShell from "@/components/account/AuthShell";
import RegisterForm from "@/components/account/RegisterForm";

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
  searchParams: { next?: string | string[] };
}) {
  const next = safeNext(searchParams.next);
  const user = await getCurrentUser();
  if (user) redirect(next);
  const t = await getT("auth");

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
      <RegisterForm next={next} />
    </AuthShell>
  );
}
