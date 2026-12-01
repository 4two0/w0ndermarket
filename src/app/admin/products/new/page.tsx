import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import ProductForm from "@/components/admin/ProductForm";
import { variantFormValues } from "@/components/admin/utils";
import { getT } from "@/lib/i18n/server";

export default async function NewProduct() {
  await requirePermission("products");
  const [cats, maxSort, t] = await Promise.all([
    db.product.findMany({ distinct: ["category"], select: { category: true }, orderBy: { category: "asc" } }),
    db.product.aggregate({ _max: { sortOrder: true } }),
    getT("admin"),
  ]);

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <Link href="/admin/products" className="a-back">{t("products.back")}</Link>
          <h1 className="a-title">{t("products.newTitle")}</h1>
        </div>
      </header>
      <section className="a-card">
        <ProductForm
          mode="create"
          categories={cats.map((c) => c.category)}
          initial={{
            id: "",
            category: "",
            title: "",
            subtitle: "",
            variants: variantFormValues([]),
            color: "#3b82f6",
            badge: "",
            features: "",
            active: true,
            sortOrder: (maxSort._max.sortOrder ?? 0) + 10,
          }}
        />
      </section>
    </div>
  );
}
