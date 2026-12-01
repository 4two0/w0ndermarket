import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import "@/styles/account.css";
import { getCurrentUser } from "@/lib/auth";
import AuthShell from "@/components/account/AuthShell";
import LoginForm from "@/components/account/LoginForm";

export const metadata: Metadata = { title: "Anmelden – w0nder.Market" };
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

  const registerHref = next === "/account" ? "/register" : `/register?next=${encodeURIComponent(next)}`;

  return (
    <AuthShell
      title="Anmelden"
      subtitle="Melde dich an, um deine Bestellungen und Keys zu sehen."
      footer={
        <>
          Noch kein Konto? <Link href={registerHref}>Jetzt registrieren</Link>
        </>
      }
    >
      <LoginForm next={next} />
    </AuthShell>
  );
}
