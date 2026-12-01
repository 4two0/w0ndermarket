import Shop from "@/components/Shop";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getActiveProducts } from "@/lib/products";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [products, user, customerCount] = await Promise.all([
    getActiveProducts(),
    getCurrentUser(),
    db.user.count({ where: { customerSince: { not: null } } }),
  ]);

  return (
    <Shop
      products={products}
      user={user ? { role: user.role } : null}
      customerCount={customerCount}
    />
  );
}
