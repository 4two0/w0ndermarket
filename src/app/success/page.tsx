import Link from "next/link";
import { stripe } from "@/lib/stripe";
import { getCurrentUser } from "@/lib/auth";
import { fulfillCheckoutSession, findOrderByStripeSession, type FulfilledOrder } from "@/lib/fulfillment";
import ClearCart from "@/components/ClearCart";
import SiteHeader from "@/components/SiteHeader";
import { durationLabel } from "@/lib/durations";

export const dynamic = "force-dynamic";

export default async function SuccessPage({
  searchParams,
}: {
  searchParams: { session_id?: string };
}) {
  const sessionId = searchParams.session_id;
  const user = await getCurrentUser();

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
                Vielen Dank für deinen Kauf!
              </h1>
              <p style={{ color: "var(--muted)" }}>
                {email && mailConfigured
                  ? `Deine Lieferung wurde zusätzlich an ${email} gesendet.`
                  : "Deine Lieferung steht unten bereit – bitte sicher abspeichern."}
              </p>
              <div className="keybox">
                {order.items.map((item) => (
                  <div className="krow" key={item.id}>
                    <div className="kt">
                      {item.title} · <span className="kdur">{durationLabel(item.duration)}</span>
                    </div>
                    <code>{item.key ?? "Wird nachgeliefert – bitte kontaktiere den Support."}</code>
                  </div>
                ))}
              </div>
              {missingKeys > 0 && (
                <p style={{ color: "var(--warn)", fontSize: ".9rem" }}>
                  {missingKeys === 1
                    ? "Ein Artikel war in der Zwischenzeit ausverkauft."
                    : `${missingKeys} Artikel waren in der Zwischenzeit ausverkauft.`}{" "}
                  Wir liefern so schnell wie möglich nach – bitte melde dich beim Support.
                </p>
              )}
              {user ? (
                <p style={{ marginTop: 18 }}>
                  <Link href="/account/orders" style={{ color: "var(--accent-2)", fontWeight: 600 }}>
                    Zu deinen Bestellungen →
                  </Link>
                </p>
              ) : order.userId ? (
                <p style={{ color: "var(--muted)", fontSize: ".9rem", marginTop: 18 }}>
                  Diese Bestellung wurde deinem Konto zugeordnet.{" "}
                  <Link href="/login?next=/account/orders" style={{ color: "var(--accent-2)", fontWeight: 600 }}>
                    Einloggen
                  </Link>
                  , um sie jederzeit wiederzufinden.
                </p>
              ) : (
                <p style={{ color: "var(--muted)", fontSize: ".9rem", marginTop: 18 }}>
                  Du hast als Gast bestellt – speichere deine Keys jetzt sicher ab. Tipp:{" "}
                  <Link href="/register" style={{ color: "var(--accent-2)", fontWeight: 600 }}>
                    Registriere dich
                  </Link>{" "}
                  (am besten mit derselben E-Mail-Adresse{email ? `, ${email}` : ""}) und kaufe künftig
                  eingeloggt ein – dann findest du Bestellungen und Keys jederzeit in deinem Konto.
                  Gastbestellungen werden aus Sicherheitsgründen nicht nachträglich verknüpft.
                </p>
              )}
            </>
          )}
          {state === "pending" && (
            <>
              <h1 className="chrome">Zahlung wird verarbeitet …</h1>
              <p style={{ color: "var(--muted)" }}>
                Sobald die Zahlung bestätigt ist, wird deine Bestellung automatisch ausgeliefert.
                Lade diese Seite in Kürze neu.
              </p>
            </>
          )}
          {state === "error" && (
            <>
              <h1 className="chrome">Bestellung nicht gefunden</h1>
              <p style={{ color: "var(--muted)" }}>
                Wir konnten diese Bestellung nicht laden. Bitte kontaktiere den Support, falls dir
                Geld abgebucht wurde.
              </p>
            </>
          )}
          <p style={{ marginTop: 24 }}>
            <Link className="btn-primary" href="/">
              Zurück zum Shop
            </Link>
          </p>
        </div>
      </main>
    </>
  );
}
