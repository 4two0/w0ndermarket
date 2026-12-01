import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { LOCALES, isLocale, type Locale } from "@/lib/i18n/config";
import { firstParam } from "@/components/admin/utils";
import FaqForm from "@/components/admin/FaqForm";
import FaqRow from "@/components/admin/FaqRow";

const num = (chunks: string) => <span className="a-num">{chunks}</span>;

type Props = { searchParams: Record<string, string | string[] | undefined> };

export default async function AdminFaq({ searchParams }: Props) {
  await requirePermission("pages");
  const tx = await getT("adminx");

  const langRaw = firstParam(searchParams.lang);
  const locale: Locale = isLocale(langRaw) ? langRaw : "de";

  const items = await db.faqItem.findMany({
    where: { locale },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <h1 className="a-title">{tx("faq.title")}</h1>
          <p className="a-sub">{tx("faq.sub")} · {tx.rich("faq.count", { num }, { count: items.length })}</p>
        </div>
      </header>

      <nav className="a-filters" aria-label={tx("faq.language")}>
        {LOCALES.map((l) => (
          <Link
            key={l}
            href={`/admin/faq?lang=${l}`}
            className={`a-btn a-btn-sm${l === locale ? " a-btn-primary" : ""}`}
            aria-current={l === locale ? "page" : undefined}
          >
            {tx(`locales.${l}` as "locales.de")}
          </Link>
        ))}
      </nav>

      <section className="a-card">
        <div className="a-card-head">
          <h2>{tx("faq.newTitle")}</h2>
        </div>
        <FaqForm mode="create" locale={locale} />
      </section>

      <section className="a-card a-card-flush">
        {items.length === 0 ? (
          <p className="a-empty">{tx("faq.empty")}</p>
        ) : (
          <ul className="a-list">
            {items.map((item) => (
              <FaqRow
                key={item.id}
                id={item.id}
                locale={locale}
                question={item.question}
                answer={item.answer}
                sortOrder={item.sortOrder}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
