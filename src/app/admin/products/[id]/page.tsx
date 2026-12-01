import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDateTime, parseFeatures } from "@/lib/format";
import { deleteProduct } from "@/lib/admin-actions";
import ProductForm from "@/components/admin/ProductForm";
import ConfirmAction from "@/components/admin/ConfirmAction";
import { firstParam, safeDecode, variantFormValues } from "@/components/admin/utils";
import { getAvailableKeyCountsByVariant } from "@/lib/products";

type Props = {
  params: { id: string };
  searchParams: Record<string, string | string[] | undefined>;
};

export default async function EditProduct({ params, searchParams }: Props) {
  await requireAdmin();
  const id = safeDecode(params.id);
  const [product, cats, available] = await Promise.all([
    db.product.findUnique({
      where: { id },
      include: {
        _count: { select: { orderItems: true, keys: true } },
        variants: { include: { _count: { select: { keys: true, orderItems: true } } } },
      },
    }),
    db.product.findMany({ distinct: ["category"], select: { category: true }, orderBy: { category: "asc" } }),
    db.licenseKey.count({ where: { productId: id, orderItemId: null } }),
  ]);
  if (!product) notFound();
  const availableByVariant = await getAvailableKeyCountsByVariant(product.variants.map((v) => v.id));

  const created = firstParam(searchParams.created) === "1";
  const sold = product._count.orderItems;

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <Link href="/admin/products" className="a-back">← Produkte</Link>
          <h1 className="a-title">{product.title}</h1>
          <p className="a-sub">
            Zuletzt geändert {formatDateTime(product.updatedAt)} · {sold}× verkauft · {available} Keys verfügbar
          </p>
        </div>
        <Link href={`/admin/keys/${encodeURIComponent(product.id)}`} className="a-btn">Keys verwalten</Link>
      </header>

      <section className="a-card">
        <ProductForm
          mode="edit"
          notice={created ? "Produkt angelegt. Jetzt Keys hinzufügen, damit es verkauft werden kann." : undefined}
          categories={cats.map((c) => c.category)}
          initial={{
            id: product.id,
            category: product.category,
            title: product.title,
            subtitle: product.subtitle,
            variants: variantFormValues(product.variants, availableByVariant),
            color: /^#[0-9a-fA-F]{6}$/.test(product.color) ? product.color : "#3b82f6",
            badge: product.badge ?? "",
            features: parseFeatures(product.features).join("\n"),
            active: product.active,
            sortOrder: product.sortOrder,
          }}
        />
      </section>

      <section className="a-card a-danger-zone">
        <div className="a-card-head">
          <h2>Produkt löschen</h2>
        </div>
        {sold > 0 ? (
          <p className="a-sub">
            Dieses Produkt wurde bereits {sold}× verkauft und kann deshalb nicht gelöscht werden.
            Deaktiviere es stattdessen – dann ist es im Shop nicht mehr sichtbar, die Bestellhistorie bleibt erhalten.
          </p>
        ) : (
          <>
            <p className="a-sub">
              Entfernt das Produkt endgültig, inklusive {product._count.keys} {product._count.keys === 1 ? "Key" : "Keys"} im Lagerbestand.
            </p>
            <ConfirmAction
              action={deleteProduct}
              fields={{ id: product.id }}
              label="Produkt löschen"
              question="Produkt und alle Keys endgültig löschen?"
              confirmLabel="Ja, löschen"
              pendingText="Wird gelöscht …"
              variant="danger"
            />
          </>
        )}
      </section>
    </div>
  );
}
