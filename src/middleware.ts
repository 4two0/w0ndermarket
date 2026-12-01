import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { LOCALE_COOKIE, resolveLocale } from "@/lib/i18n/config";
import { translatorFor } from "@/lib/i18n";

// Erste Schutzschicht: leitet nicht eingeloggte Besucher von /account und /admin weg.
// Die eigentliche Prüfung (Rolle, Sperre) passiert zusätzlich serverseitig per
// requireUser()/requireAdmin(), weil das Token veraltet sein kann.

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  if (pathname.startsWith("/api/admin")) {
    if (!session || (session.role !== "ADMIN" && session.role !== "STAFF")) {
      const locale = resolveLocale(req.cookies.get(LOCALE_COOKIE)?.value, req.headers.get("accept-language"));
      return NextResponse.json({ error: translatorFor(locale, "common")("errors.forbidden") }, { status: 403 });
    }
    return NextResponse.next();
  }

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

export const config = {
  matcher: ["/account/:path*", "/admin/:path*", "/api/admin/:path*"],
};
