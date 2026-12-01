import Stripe from "stripe";

const key = process.env.STRIPE_SECRET_KEY;

if (!key) {
  // Bewusst nur warnen statt werfen: so startet der Dev-Server auch ohne Keys,
  // der Checkout schlaegt dann aber kontrolliert fehl (siehe /api/checkout).
  console.warn("[stripe] STRIPE_SECRET_KEY ist nicht gesetzt – Checkout ist deaktiviert.");
}

export const stripe = key
  ? new Stripe(key, { apiVersion: "2024-06-20" })
  : null;
