import type { Metadata } from "next";
import Link from "next/link";
import "@/styles/account.css";
import { getCurrentUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { consumeVerifyToken, type VerifyResult } from "@/lib/auth-actions";
import AuthShell from "@/components/account/AuthShell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("social.verify.metaTitle") }) };
}
export const dynamic = "force-dynamic";

// /verify?token=... – bestätigt die E-Mail-Adresse (Single-Use-Token) und zeigt das Ergebnis.
export default async function VerifyPage({
  searchParams,
}: {
  searchParams: { token?: string | string[] };
}) {
  const token = typeof searchParams.token === "string" ? searchParams.token : "";
  const [t, user] = await Promise.all([getT("social"), getCurrentUser()]);

  const result: VerifyResult = await consumeVerifyToken(token);

  const titleKey =
    result === "ok" ? "verify.okTitle" : result === "already" ? "verify.alreadyTitle" : "verify.invalidTitle";
  const bodyKey =
    result === "ok" ? "verify.okBody" : result === "already" ? "verify.alreadyBody" : "verify.invalidBody";

  const target = user ? "/account" : "/login";
  const targetLabel = user ? t("verify.toAccount") : t("verify.toLogin");

  return (
    <AuthShell title={t(titleKey)} subtitle={t(bodyKey)} footer={<Link href={target}>{targetLabel}</Link>}>
      <div className="acc-form">
        <Link href={target} className="btn-primary acc-btn-inline">
          {targetLabel}
        </Link>
      </div>
    </AuthShell>
  );
}
