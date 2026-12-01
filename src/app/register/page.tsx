import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import "@/styles/account.css";
import { getCurrentUser } from "@/lib/auth";
import AuthShell from "@/components/account/AuthShell";
import RegisterForm from "@/components/account/RegisterForm";

export const metadata: Metadata = { title: "Registrieren – w0nder.Market" };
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

  const loginHref = next === "/account" ? "/login" : `/login?next=${encodeURIComponent(next)}`;

  return (
    <AuthShell
      title="Konto erstellen"
      subtitle="Mit deinem ersten Kauf wirst du automatisch Customer."
      footer={
        <>
          Schon ein Konto? <Link href={loginHref}>Anmelden</Link>
        </>
      }
    >
      <RegisterForm next={next} />
    </AuthShell>
  );
}
