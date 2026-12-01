/*
 * w0nder.Market – minimaler, sicherer Service Worker.
 *
 * Strategie:
 *  - Nur GET-Anfragen werden überhaupt behandelt (POST/PUT/… werden nie
 *    abgefangen, damit Formulare, Checkout und Mutationen unberührt bleiben).
 *  - Statische, gleich-origin Assets (/_next/static/…, Icons, Bilder, das
 *    Manifest) werden cache-first ausgeliefert.
 *  - Alles andere läuft network-first mit Fallback auf den Cache.
 *  - Sensible/private Pfade (API, Admin, Konto, Login, Checkout, …) werden
 *    NIE abgefangen oder gecacht – sie gehen immer direkt ans Netz.
 *  - Alte Caches werden beim activate aufgeräumt.
 *
 * Dependency-frei. Beim Erhöhen des CACHE_VERSION werden alte Caches entfernt.
 */

const CACHE_VERSION = "v1";
const CACHE_NAME = `wonder-market-${CACHE_VERSION}`;
const OFFLINE_URL = "/offline.html";

// Pfade, die niemals vom Service Worker behandelt oder gecacht werden dürfen.
// Auth-/Konto-/Checkout-Bereiche mit möglichen Set-Cookie-Headern bleiben außen vor.
const BYPASS_PREFIXES = [
  "/api/",
  "/admin",
  "/account",
  "/login",
  "/register",
  "/success",
  "/checkout",
];

// Prüft, ob ein Pfad einen der sensiblen Präfixe trifft.
function isBypassed(pathname) {
  return BYPASS_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p)
  );
}

// Erkennt statische, cache-fähige Assets gleicher Herkunft.
function isStaticAsset(url) {
  if (url.pathname.startsWith("/_next/static/")) return true;
  if (url.pathname === "/manifest.webmanifest") return true;
  if (url.pathname.startsWith("/icons/")) return true;
  // Gängige statische Dateiendungen
  return /\.(?:css|js|woff2?|ttf|otf|eot|png|jpe?g|gif|svg|webp|avif|ico)$/i.test(
    url.pathname
  );
}

self.addEventListener("install", (event) => {
  // Offline-Fallback vorab in den Cache legen; Fehler nicht fatal werden lassen.
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.add(new Request(OFFLINE_URL, { cache: "reload" }));
      } catch (_) {
        /* offline.html ist optional – Installation nicht blockieren */
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  // Alte Caches entfernen und sofort die Kontrolle übernehmen.
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("wonder-market-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;

  // Nur GET behandeln – alle anderen Methoden direkt durchlassen.
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Nur gleiche Herkunft; fremde Origins nicht anfassen.
  if (url.origin !== self.location.origin) return;

  // Sensible Pfade niemals abfangen.
  if (isBypassed(url.pathname)) return;

  // Statische Assets: cache-first.
  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(req));
    return;
  }

  // Navigationen (HTML-Seiten): network-first mit Offline-Fallback.
  if (req.mode === "navigate") {
    event.respondWith(networkFirstNavigation(req));
    return;
  }

  // Sonstige GETs: network-first ohne Offline-Seite.
  event.respondWith(networkFirst(req));
});

async function cacheFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(req);
  if (cached) return cached;
  try {
    const res = await fetch(req);
    if (res && res.ok && res.type === "basic") {
      cache.put(req, res.clone());
    }
    return res;
  } catch (err) {
    // Kein Netz und kein Cache – Fehler weiterreichen.
    throw err;
  }
}

async function networkFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const res = await fetch(req);
    if (res && res.ok && res.type === "basic") {
      cache.put(req, res.clone());
    }
    return res;
  } catch (err) {
    const cached = await cache.match(req);
    if (cached) return cached;
    throw err;
  }
}

async function networkFirstNavigation(req) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const res = await fetch(req);
    return res;
  } catch (err) {
    const cached = await cache.match(req);
    if (cached) return cached;
    const offline = await cache.match(OFFLINE_URL);
    if (offline) return offline;
    throw err;
  }
}
