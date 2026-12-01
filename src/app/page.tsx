import Shop from "@/components/Shop";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getActiveProducts, getAvailableKeyCounts } from "@/lib/products";

export const dynamic = "force-dynamic";

export default async function Home() {
  const products = await getActiveProducts();
  const [stock, user, customerCount] = await Promise.all([
    getAvailableKeyCounts(products.map((p) => p.id)),
    getCurrentUser(),
    db.user.count({ where: { customerSince: { not: null } } }),
  ]);

  return (
    <Shop
      products={products}
      stock={stock}
      user={user ? { role: user.role } : null}
      customerCount={customerCount}
    />
  );
}
