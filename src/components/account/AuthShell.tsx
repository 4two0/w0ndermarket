"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import LanguageSwitcher from "@/components/LanguageSwitcher";

export default function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const t = useT();
  return (
    <main className="acc-auth">
      <div className="acc-auth-wrap">
        <div className="acc-auth-card">
          <Link href="/" className="acc-auth-logo" aria-label={t("auth.logoLink")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt={t("common.brand.logoAlt")} />
          </Link>
          <h1 className="chrome acc-auth-title">{title}</h1>
          <p className="acc-muted acc-auth-sub">{subtitle}</p>
          {children}
          <div className="acc-auth-foot">{footer}</div>
        </div>
        <div className="acc-auth-lang">
          <LanguageSwitcher />
        </div>
      </div>
    </main>
  );
}
