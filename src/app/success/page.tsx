import Link from "next/link";
import { stripe } from "@/lib/stripe";
import { fulfillOrder, findOrder } from "@/lib/fulfillment";
import ClearCart from "@/components/ClearCart";

export const dynamic = "force-dynamic";

export default async function SuccessPage({
  searchParams,
}: {
  searchParams: { session_id?: string };
}) {
  const sessionId = searchParams.session_id;

  let email = "";
  let keys: { title: string; key: string }[] = [];
  let state: "ok" | "pending" | "error" = "error";

  if (sessionId && stripe) {
    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      email = session.customer_details?.email || "";
      if (session.payment_status === "paid") {
        // Idempotente Lieferung: falls der Webhook schon geliefert hat, kommt dieselbe
        // Bestellung zurueck; sonst wird hier ausgeliefert.
        let cart: { productId: string; quantity: number }[] = [];
        try {
          cart = JSON.parse((session.metadata?.cart as string) || "[]");
        } catch {}
        const order =
          (await findOrder(sessionId)) ??
          (await fulfillOrder(sessionId, email, cart));
        keys = order.items.map((i) => ({ title: i.title, key: i.key }));
        state = "ok";
      } else {
        state = "pending";
      }
    } catch (err) {
      console.error("[success] Fehler:", err);
      state = "error";
    }
  }

  return (
    <main className="wrap">
      <ClearCart />
      <div className="success">
        {state === "ok" && (
          <>
            <div className="check">✓</div>
            <h1 className="chrome" style={{ marginBottom: 8 }}>
              Vielen Dank für deinen Kauf!
            </h1>
            <p style={{ color: "var(--muted)" }}>
              {email
                ? `Deine Lieferung wurde an ${email} gesendet.`
                : "Deine Lieferung steht unten bereit."}
            </p>
            <div className="keybox">
              {keys.map((k, i) => (
                <div className="krow" key={i}>
                  <div className="kt">{k.title}</div>
                  <code>{k.key}</code>
                </div>
              ))}
            </div>
          </>
        )}
        {state === "pending" && (
          <>
            <h1 className="chrome">Zahlung wird verarbeitet …</h1>
            <p style={{ color: "var(--muted)" }}>
              Sobald die Zahlung bestätigt ist, erhältst du deine Lieferung per
              E-Mail. Lade diese Seite in Kürze neu.
            </p>
          </>
        )}
        {state === "error" && (
          <>
            <h1 className="chrome">Bestellung nicht gefunden</h1>
            <p style={{ color: "var(--muted)" }}>
              Wir konnten diese Bestellung nicht laden. Bitte kontaktiere den
              Support, falls dir Geld abgebucht wurde.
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
  );
}
