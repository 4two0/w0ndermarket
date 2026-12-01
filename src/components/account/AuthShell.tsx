import Link from "next/link";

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
  return (
    <main className="acc-auth">
      <div className="acc-auth-card">
        <Link href="/" className="acc-auth-logo" aria-label="Zurück zum Shop">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="w0nder.Market" />
        </Link>
        <h1 className="chrome acc-auth-title">{title}</h1>
        <p className="acc-muted acc-auth-sub">{subtitle}</p>
        {children}
        <div className="acc-auth-foot">{footer}</div>
      </div>
    </main>
  );
}
