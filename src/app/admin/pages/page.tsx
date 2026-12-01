import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { getFormat, getT } from "@/lib/i18n/server";
import { LOCALES, isLocale, type Locale } from "@/lib/i18n/config";
import { firstParam } from "@/components/admin/utils";
import LegalPageForm from "@/components/admin/LegalPageForm";

const SLUGS = ["impressum", "datenschutz", "agb", "widerruf"] as const;

type Props = { searchParams: Record<string, string | string[] | undefined> };

export default async function AdminPages({ searchParams }: Props) {
  await requirePermission("pages");
  const [tx, fmt] = await Promise.all([getT("adminx"), getFormat()]);

  const langRaw = firstParam(searchParams.lang);
  const locale: Locale = isLocale(langRaw) ? langRaw : "de";

  const rows = await db.page.findMany({ where: { locale, slug: { in: [...SLUGS] } } });
  const bySlug = new Map(rows.map((r) => [r.slug, r]));

  const slugHeading: Record<(typeof SLUGS)[number], string> = {
    impressum: tx("pages.slugImpressum"),
    datenschutz: tx("pages.slugDatenschutz"),
    agb: tx("pages.slugAgb"),
    widerruf: tx("pages.slugWiderruf"),
  };

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <h1 className="a-title">{tx("pages.title")}</h1>
          <p className="a-sub">{tx("pages.sub")}</p>
        </div>
      </header>

      <nav className="a-filters" aria-label={tx("pages.language")}>
        {LOCALES.map((l) => (
          <Link
            key={l}
            href={`/admin/pages?lang=${l}`}
            className={`a-btn a-btn-sm${l === locale ? " a-btn-primary" : ""}`}
            aria-current={l === locale ? "page" : undefined}
          >
            {tx(`locales.${l}` as "locales.de")}
          </Link>
        ))}
      </nav>

      {SLUGS.map((slug) => {
        const row = bySlug.get(slug);
        return (
          <LegalPageForm
            key={`${slug}-${locale}`}
            slug={slug}
            locale={locale}
            heading={slugHeading[slug]}
            title={row?.title ?? ""}
            content={row?.content ?? ""}
            updatedLabel={row ? tx("pages.lastUpdated", { date: fmt.dateTime(row.updatedAt) }) : null}
          />
        );
      })}
    </div>
  );
}
