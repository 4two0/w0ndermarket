import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseFeatures } from "@/lib/format";
import { getFormat, getT } from "@/lib/i18n/server";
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
  await requirePermission("products");
  const [t, fmt] = await Promise.all([getT("admin"), getFormat()]);
  const id = safeDecode(params.id);
  const [product, cats, available] = await Promise.all([
    db.product.findUnique({
      where: { id },
      include: {
        _count: { select: { orderItems: true, keys: true } },
        variants: { include: { _count: { select: { keys: true, orderItems: true } } } },
        media: { orderBy: { sortOrder: "asc" } },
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
          <Link href="/admin/products" className="a-back">{t("products.back")}</Link>
          <h1 className="a-title">{product.title}</h1>
          <p className="a-sub">
            {t("products.editSub", { date: fmt.dateTime(product.updatedAt), sold, available })}
          </p>
        </div>
        <Link href={`/admin/keys/${encodeURIComponent(product.id)}`} className="a-btn">{t("common.manageKeys")}</Link>
      </header>

      <section className="a-card">
        <ProductForm
          mode="edit"
          notice={created ? t("products.createdNotice") : undefined}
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
            description: product.description ?? "",
            deliveryNote: product.deliveryNote ?? "",
            mirageProductRef: product.mirageProductRef ?? "",
            imageUrl: product.imageUrl,
            deliveryFile: product.deliveryFile,
            media: product.media.map((m) => ({ id: m.id, kind: m.kind, url: m.url })),
          }}
        />
      </section>

      <section className="a-card a-danger-zone">
        <div className="a-card-head">
          <h2>{t("products.deleteTitle")}</h2>
        </div>
        {sold > 0 ? (
          <p className="a-sub">{t("products.cannotDelete", { count: sold })}</p>
        ) : (
          <>
            <p className="a-sub">{t("products.deleteInfo", { count: product._count.keys })}</p>
            <ConfirmAction
              action={deleteProduct}
              fields={{ id: product.id }}
              label={t("products.deleteLabel")}
              question={t("products.deleteQuestion")}
              confirmLabel={t("products.deleteConfirm")}
              pendingText={t("products.deleting")}
              variant="danger"
            />
          </>
        )}
      </section>
    </div>
  );
}
