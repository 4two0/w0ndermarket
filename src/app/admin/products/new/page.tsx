import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import ProductForm from "@/components/admin/ProductForm";
import { variantFormValues } from "@/components/admin/utils";

export default async function NewProduct() {
  await requireAdmin();
  const [cats, maxSort] = await Promise.all([
    db.product.findMany({ distinct: ["category"], select: { category: true }, orderBy: { category: "asc" } }),
    db.product.aggregate({ _max: { sortOrder: true } }),
  ]);

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <Link href="/admin/products" className="a-back">← Produkte</Link>
          <h1 className="a-title">Neues Produkt</h1>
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
