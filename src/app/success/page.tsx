import type { Metadata } from "next";
import Link from "next/link";
import { stripe } from "@/lib/stripe";
import { getCurrentUser } from "@/lib/auth";
import { fulfillCheckoutSession, findOrderByStripeSession, type FulfilledOrder } from "@/lib/fulfillment";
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
  searchParams: { session_id?: string };
}) {
  const sessionId = searchParams.session_id;
  const [user, t, tc, durationLabel] = await Promise.all([
    getCurrentUser(),
    getT("shop"),
    getT("common"),
    getDurationLabel(),
  ]);

  let email = "";
  let order: FulfilledOrder | null = null;
  let state: "ok" | "pending" | "error" = "error";

  if (sessionId && stripe) {
    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      email = session.customer_details?.email || session.customer_email || "";
      if (session.payment_status === "paid") {
        // Idempotente Lieferung: Hat der Webhook schon geliefert, kommt dieselbe
        // Bestellung zurück; sonst wird hier ausgeliefert.
        order = (await findOrderByStripeSession(sessionId)) ?? (await fulfillCheckoutSession(session));
        state = "ok";
      } else {
        state = "pending";
      }
    } catch (err) {
      console.error("[success] Fehler:", err);
      state = "error";
    }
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
                {order.items.map((item) => (
                  <div className="krow" key={item.id}>
                    <div className="kt">
                      {item.title} · <span className="kdur">{durationLabel(item.duration)}</span>
                    </div>
                    <code>{item.key ?? t("success.keyPending")}</code>
                  </div>
                ))}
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
