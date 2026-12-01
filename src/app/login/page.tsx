import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import "@/styles/account.css";
import { getCurrentUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import AuthShell from "@/components/account/AuthShell";
import LoginForm from "@/components/account/LoginForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("auth.login.metaTitle") }) };
}
export const dynamic = "force-dynamic";

function safeNext(raw: string | string[] | undefined): string {
  const v = typeof raw === "string" ? raw : "";
  if (!v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\")) return "/account";
  if (/^\/(login|register|logout)(\/|\?|$)/.test(v)) return "/account";
  return v;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: { next?: string | string[] };
}) {
  const next = safeNext(searchParams.next);
  const user = await getCurrentUser();
  if (user) redirect(next);
  const t = await getT("auth");

  const registerHref = next === "/account" ? "/register" : `/register?next=${encodeURIComponent(next)}`;

  return (
    <AuthShell
      title={t("login.title")}
      subtitle={t("login.subtitle")}
      footer={
        <>
          {t("login.noAccount")} <Link href={registerHref}>{t("login.registerLink")}</Link>
        </>
      }
    >
      <LoginForm next={next} />
    </AuthShell>
  );
}
