import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { parsePermissions } from "@/lib/permissions";
import { getT } from "@/lib/i18n/server";
import AdminNav from "@/components/admin/AdminNav";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import "@/styles/admin.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: `${t("admin.metaTitle")} · ${t("common.meta.title")}`,
    robots: { index: false, follow: false },
  };
}

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [admin, t, tc] = await Promise.all([requireStaff(), getT("admin"), getT("common")]);
  const isAdmin = admin.role === "ADMIN";
  const permissions = parsePermissions(admin.permissions);
  return (
    <div className="a-shell">
      <aside className="a-side">
        <Link href="/admin" className="a-logo" aria-label={t("layout.logoAria")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt={tc("brand.logoAlt")} />
          <span className="a-logo-tag">{t("layout.tag")}</span>
        </Link>
        <AdminNav permissions={permissions} isAdmin={isAdmin} />
        <div className="a-side-user" title={admin.email}>
          <span className="a-side-user-label">{t("layout.signedInAs")}</span>
          <span className="a-side-user-mail">{admin.email}</span>
        </div>
        <LanguageSwitcher className="a-lang" />
      </aside>
      <main className="a-main">{children}</main>
    </div>
  );
}
