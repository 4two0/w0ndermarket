import type { Metadata } from "next";
import Link from "next/link";
import { stripe } from "@/lib/stripe";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { fulfillCheckoutSession, findOrderByStripeSession, type FulfilledOrder } from "@/lib/fulfillment";
import { applyPaidSideEffects } from "@/lib/post-purchase";
import ClearCart from "@/components/ClearCart";
import SiteHeader from "@/components/SiteHeader";
import { getDurationLabel, getT } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("common.pageTitle", { title: t("shop.success.metaTitle") }) };
}

const linkStyle = { color: "var(--accent-2)", fontWeight: 600 } as const;

export default async function SuccessPage({
  searchParams,
}: {
  searchParams: { session_id?: string; order?: string };
}) {
  const sessionId = searchParams.session_id;
  const orderParam = searchParams.order;
  const [user, t, tc, tw, durationLabel] = await Promise.all([
    getCurrentUser(),
    getT("shop"),
    getT("common"),
    getT("wallet"),
    getDurationLabel(),
  ]);

  let email = "";
  let order: FulfilledOrder | null = null;
  let state: "ok" | "pending" | "error" = "error";

  if (orderParam && user) {
    // Mit Guthaben vollständig bezahlte Bestellung (ohne Stripe-Session) – nur für den Eigentümer.
    const dbOrder = await db.order.findFirst({
      where: { id: orderParam, userId: user.id, status: "PAID" },
      include: { items: { include: { key: true }, orderBy: { id: "asc" } } },
    });
    if (dbOrder) {
      email = dbOrder.email;
      order = {
        id: dbOrder.id,
        stripeSessionId: dbOrder.stripeSessionId,
        userId: dbOrder.userId,
        email: dbOrder.email,
        totalCents: dbOrder.totalCents,
        status: dbOrder.status,
        createdAt: dbOrder.createdAt,
        items: dbOrder.items.map((i) => ({
          id: i.id,
          productId: i.productId,
          variantId: i.variantId,
          duration: i.duration,
          title: i.title,
          unitCents: i.unitCents,
          key: i.key?.value ?? null,
        })),
      };
      state = "ok";
    }
  } else if (sessionId && stripe) {
    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      email = session.customer_details?.email || session.customer_email || "";
      if (session.payment_status === "paid") {
        // Idempotente Lieferung: Hat der Webhook schon geliefert, kommt dieselbe
        // Bestellung zurück; sonst wird hier ausgeliefert. Nebeneffekte sind idempotent.
        order = (await findOrderByStripeSession(sessionId)) ?? (await fulfillCheckoutSession(session));
        await applyPaidSideEffects(order, session.metadata);
        state = "ok";
      } else {
        state = "pending";
      }
    } catch (err) {
      console.error("[success] Fehler:", err);
      state = "error";
    }
  }

  // Lieferhinweise und Download-Dateien je Produkt (für die Anzeige der Keys).
  const productInfo = new Map<string, { deliveryNote: string | null; deliveryFile: string | null }>();
  if (order) {
    const ids = Array.from(new Set(order.items.map((i) => i.productId)));
    const products = await db.product.findMany({
      where: { id: { in: ids } },
      select: { id: true, deliveryNote: true, deliveryFile: true },
    });
    for (const p of products) productInfo.set(p.id, { deliveryNote: p.deliveryNote, deliveryFile: p.deliveryFile });
  }

  const missingKeys = order ? order.items.filter((i) => !i.key).length : 0;
  const mailConfigured = !!process.env.SMTP_HOST;

  return (
    <>
      <SiteHeader user={user ? { role: user.role } : null} />
      <main className="wrap">
        {state !== "error" && <ClearCart />}
        <div className="success">
          {state === "ok" && order && (
            <>
              <div className="check">✓</div>
              <h1 className="chrome" style={{ marginBottom: 8 }}>
                {t("success.title")}
              </h1>
              <p style={{ color: "var(--muted)" }}>
                {email && mailConfigured ? t("success.sentTo", { email }) : t("success.ready")}
              </p>
              <div className="keybox">
                {order.items.map((item) => {
                  const info = productInfo.get(item.productId);
                  return (
                    <div className="krow" key={item.id}>
                      <div className="kt">
                        {item.title} · <span className="kdur">{durationLabel(item.duration)}</span>
                      </div>
                      <code>{item.key ?? t("success.keyPending")}</code>
                      {info?.deliveryNote && (
                        <p style={{ color: "var(--muted)", fontSize: ".82rem", margin: "6px 0 0", whiteSpace: "pre-wrap" }}>
                          {info.deliveryNote}
                        </p>
                      )}
                      {info?.deliveryFile && user && (
                        <p style={{ margin: "6px 0 0" }}>
                          <a href={`/api/download/${encodeURIComponent(item.productId)}`} style={linkStyle}>
                            {tw("delivery.downloadLabel")}
                          </a>
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
              {missingKeys > 0 && (
                <p style={{ color: "var(--warn)", fontSize: ".9rem" }}>
                  {t("success.soldOutMeanwhile", { count: missingKeys })} {t("success.restock")}
                </p>
              )}
              {user ? (
                <p style={{ marginTop: 18 }}>
                  <Link href="/account/orders" style={linkStyle}>
                    {t("success.toOrders")}
                  </Link>
                </p>
              ) : order.userId ? (
                <p style={{ color: "var(--muted)", fontSize: ".9rem", marginTop: 18 }}>
                  {t.rich("success.assigned", {
                    link: (chunks) => (
                      <Link href="/login?next=/account/orders" style={linkStyle}>
                        {chunks}
                      </Link>
                    ),
                  })}
                </p>
              ) : (
                <p style={{ color: "var(--muted)", fontSize: ".9rem", marginTop: 18 }}>
                  {t.rich(
                    email ? "success.guestWithEmail" : "success.guest",
                    {
                      link: (chunks) => (
                        <Link href="/register" style={linkStyle}>
                          {chunks}
                        </Link>
                      ),
                    },
                    { email }
                  )}
                </p>
              )}
            </>
          )}
          {state === "pending" && (
            <>
              <h1 className="chrome">{t("success.pendingTitle")}</h1>
              <p style={{ color: "var(--muted)" }}>{t("success.pendingText")}</p>
            </>
          )}
          {state === "error" && (
            <>
              <h1 className="chrome">{t("success.errorTitle")}</h1>
              <p style={{ color: "var(--muted)" }}>{t("success.errorText")}</p>
            </>
          )}
          <p style={{ marginTop: 24 }}>
            <Link className="btn-primary" href="/">
              {tc("backToShop")}
            </Link>
          </p>
        </div>
      </main>
    </>
  );
}
