"use client";

import { useEffect, useRef, useState } from "react";

// PayPal Smart Buttons (neutral vom zweiten Shop übernommen).
// Lädt das PayPal-JS-SDK mit der öffentlichen Client-ID und rendert den Button.
// createOrder/onApprove rufen unsere serverseitigen Routen auf – Betrag und Lieferung
// werden ausschließlich dort bestimmt; der Browser liefert nur die Warenkorb-Auswahl.

export interface PayPalPayload {
  items: { productId: string; variantId: string; qty: number }[];
  couponCode?: string;
  useBalance?: boolean;
}

interface Props {
  clientId: string;
  /** Liefert bei jedem Aufruf den aktuellen Warenkorb-Stand (wird in einen Ref gespiegelt). */
  getPayload: () => PayPalPayload;
  onError: (message: string) => void;
  onStart?: () => void;
  genericError: string;
  /** Trenner-Text über dem Button ("oder bezahle mit") – erscheint erst, wenn der Button geladen ist. */
  dividerLabel?: string;
}

let sdkPromise: Promise<void> | null = null;

function loadSdk(clientId: string): Promise<void> {
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-paypal-sdk]");
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("PayPal SDK load error")));
      return;
    }
    const s = document.createElement("script");
    const params = new URLSearchParams({
      "client-id": clientId,
      currency: "EUR",
      intent: "capture",
      components: "buttons",
      "disable-funding": "credit,card",
    });
    s.src = `https://www.paypal.com/sdk/js?${params.toString()}`;
    s.async = true;
    s.dataset.paypalSdk = "1";
    s.onload = () => resolve();
    s.onerror = () => {
      sdkPromise = null;
      reject(new Error("PayPal SDK load error"));
    };
    document.body.appendChild(s);
  });
  return sdkPromise;
}

export default function PayPalCheckout({ clientId, getPayload, onError, onStart, genericError, dividerLabel }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);
  // Immer den aktuellsten getPayload benutzen, ohne die Buttons neu zu rendern.
  const payloadRef = useRef(getPayload);
  payloadRef.current = getPayload;

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;

    loadSdk(clientId)
      .then(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const paypal = (window as any).paypal;
        if (cancelled || !paypal || !containerRef.current) return;
        containerRef.current.innerHTML = "";

        paypal
          .Buttons({
            style: { layout: "horizontal", color: "blue", shape: "pill", height: 44, tagline: false },
            createOrder: async () => {
              onStart?.();
              const res = await fetch("/api/paypal/create", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payloadRef.current()),
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok || !data.id) {
                onError(data.error || genericError);
                throw new Error(data.error || "create failed");
              }
              return data.id as string;
            },
            onApprove: async (data: { orderID: string }) => {
              const res = await fetch("/api/paypal/capture", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ orderID: data.orderID, ...payloadRef.current() }),
              });
              const out = await res.json().catch(() => ({}));
              if (!res.ok || !out.url) {
                onError(out.error || genericError);
                throw new Error(out.error || "capture failed");
              }
              window.location.href = out.url as string;
            },
            onError: () => onError(genericError),
          })
          .render(containerRef.current)
          .then(() => {
            if (!cancelled) setReady(true);
          });
      })
      .catch(() => {
        // SDK konnte nicht geladen werden (z. B. falsche/fehlende Client-ID): PayPal still
        // ausblenden statt einen Fehler zu zeigen – der normale Checkout bleibt nutzbar.
        if (!cancelled && containerRef.current) containerRef.current.innerHTML = "";
      });

    return () => {
      cancelled = true;
    };
  }, [clientId, genericError, onError, onStart]);

  if (!clientId) return null;
  return (
    <div className="cart-paypal">
      {ready && dividerLabel && (
        <div className="cart-paydivider">
          <span>{dividerLabel}</span>
        </div>
      )}
      <div ref={containerRef} className="paypal-buttons-host" />
    </div>
  );
}
