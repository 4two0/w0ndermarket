import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { LOCALE_COOKIE, resolveLocale } from "@/lib/i18n/config";
import { translatorFor } from "@/lib/i18n";

// Erste Schutzschicht: leitet nicht eingeloggte Besucher von /account und /admin weg.
// Die eigentliche Prüfung (Rolle, Sperre) passiert zusätzlich serverseitig per
// requireUser()/requireStaff()/requirePermission(), weil das Token veraltet sein kann.
// Außerdem: Empfehlungs-Links (?ref=CODE) merken wir als Cookie wm_ref vor (siehe unten).

// [REFERRAL] Werbe-Code aus ?ref= als Cookie sichern, damit er die Registrierung erreicht.
const REF_COOKIE = "wm_ref";
const REF_MAX_AGE = 60 * 60 * 24 * 30; // 30 Tage

function withReferral(req: NextRequest, res: NextResponse): NextResponse {
  const raw = req.nextUrl.searchParams.get("ref");
  if (!raw) return res;
  const code = raw.replace(/[^a-zA-Z0-9]/g, "").slice(0, 32);
  if (!code) return res;
  res.cookies.set(REF_COOKIE, code, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: REF_MAX_AGE,
  });
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Geschützte Bereiche zuerst behandeln (Session nötig).
  if (pathname.startsWith("/api/admin")) {
    const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
    if (!session || (session.role !== "ADMIN" && session.role !== "STAFF")) {
      const locale = resolveLocale(req.cookies.get(LOCALE_COOKIE)?.value, req.headers.get("accept-language"));
      return NextResponse.json({ error: translatorFor(locale, "common")("errors.forbidden") }, { status: 403 });
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/account") || pathname.startsWith("/admin")) {
    const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
    if (!session) {
      const url = req.nextUrl.clone();
      url.pathname = "/login";
      url.search = `?next=${encodeURIComponent(pathname)}`;
      return NextResponse.redirect(url);
    }
    if (pathname.startsWith("/admin") && session.role !== "ADMIN" && session.role !== "STAFF") {
      const url = req.nextUrl.clone();
      url.pathname = "/account";
      url.search = "";
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  // Öffentliche Seiten: nur den Empfehlungs-Code vormerken, sonst nichts tun.
  return withReferral(req, NextResponse.next());
}

export const config = {
  // Öffentliche Seiten (Startseite, Produkt-/Register-Seiten) werden mit erfasst, damit
  // ?ref=CODE als Cookie gesichert werden kann; Assets/_next/API bleiben außen vor.
  matcher: ["/", "/account/:path*", "/admin/:path*", "/api/admin/:path*", "/product/:path*", "/register"],
};
