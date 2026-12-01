"use client";

import { useEffect } from "react";

/**
 * Registriert den Service Worker (/sw.js) nach dem `load`-Event des Fensters.
 *
 * - Läuft nur im Browser (kein Zugriff auf `window`/`navigator` auf dem Server).
 * - Nur in Produktion aktiv, damit die lokale Entwicklung nicht durch
 *   gecachte Assets gestört wird.
 * - Rendert nichts in den DOM.
 */
export default function PwaRegister(): null {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    const onLoad = () => {
      navigator.serviceWorker.register("/sw.js").catch((err) => {
        // Registrierung ist best-effort – Fehler nur protokollieren.
        console.error("Service-Worker-Registrierung fehlgeschlagen:", err);
      });
    };

    // Falls die Seite bereits geladen ist, sofort registrieren.
    if (document.readyState === "complete") {
      onLoad();
    } else {
      window.addEventListener("load", onLoad);
      return () => window.removeEventListener("load", onLoad);
    }
  }, []);

  return null;
}
