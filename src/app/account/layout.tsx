import type { Metadata } from "next";
import Link from "next/link";
import "@/styles/account.css";
import { requireUser } from "@/lib/auth";
import { logoutAction } from "@/lib/auth-actions";
import AccountNav from "@/components/account/AccountNav";

export const metadata: Metadata = { title: "Mein Konto – w0nder.Market" };
export const dynamic = "force-dynamic";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/account");

  return (
    <div className="acc">
      <header className="acc-top">
        <div className="wrap acc-top-inner">
          <Link href="/" className="acc-brand" aria-label="Zur Startseite">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="w0nder.Market" />
          </Link>
          <div className="acc-user">
            <span className="acc-user-name">{user.name || user.email}</span>
            <form action={logoutAction}>
              <button type="submit" className="iconbtn acc-logout">
                Logout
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
