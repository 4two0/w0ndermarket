import type { Metadata } from "next";
import Link from "next/link";
import "@/styles/account.css";
import { requireUser } from "@/lib/auth";
import { logoutAction } from "@/lib/auth-actions";
import { getT } from "@/lib/i18n/server";
import AccountNav from "@/components/account/AccountNav";
import LanguageSwitcher from "@/components/LanguageSwitcher";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("account.metaTitle") }) };
}

export const dynamic = "force-dynamic";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const [user, t, tc] = await Promise.all([requireUser("/account"), getT("account"), getT("common")]);

  return (
    <div className="acc">
      <header className="acc-top">
        <div className="wrap acc-top-inner">
          <Link href="/" className="acc-brand" aria-label={t("header.home")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt={tc("brand.logoAlt")} />
          </Link>
          <div className="acc-user">
            <span className="acc-user-name">{user.name || user.email}</span>
            <LanguageSwitcher />
            <form action={logoutAction}>
              <button type="submit" className="iconbtn acc-logout">
                {t("header.logout")}
              </button>
            </form>
          </div>
        </div>
        <div className="wrap">
          <AccountNav isAdmin={user.role === "ADMIN"} />
        </div>
      </header>
      <main className="wrap acc-main">{children}</main>
    </div>
  );
}
