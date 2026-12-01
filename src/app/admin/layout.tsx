import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import AdminNav from "@/components/admin/AdminNav";
import "@/styles/admin.css";

export const metadata: Metadata = {
  title: "Admin · w0nder.Market",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="a-shell">
      <aside className="a-side">
        <Link href="/admin" className="a-logo" aria-label="Admin-Dashboard">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="w0nder.Market" />
          <span className="a-logo-tag">Admin</span>
        </Link>
        <AdminNav />
        <div className="a-side-user" title={admin.email}>
          <span className="a-side-user-label">Angemeldet als</span>
          <span className="a-side-user-mail">{admin.email}</span>
        </div>
      </aside>
      <main className="a-main">{children}</main>
    </div>
  );
}
