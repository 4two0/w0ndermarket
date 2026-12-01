import type { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";

// CSV-Export der Bestellungen bzw. des Tagesumsatzes.
//   /admin/orders/export            → eine Zeile je Bestellung (mit Rabatt-/Summenspalten)
//   /admin/orders/export?type=revenue → Umsatz je Tag (nur bezahlte Bestellungen)
// Dieselben Filter wie die Bestellliste (q, status) werden übernommen.
// Deutsch-Excel-freundlich: Semikolon als Trenner, Komma als Dezimaltrenner, UTF-8-BOM.

export const dynamic = "force-dynamic";

/** Cent → "12,34" (deutsches Dezimalkomma). */
function eur(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

/** Ein CSV-Feld sicher quoten (Semikolon, Anführungszeichen, Zeilenumbruch). */
function cell(value: string | number): string {
  const s = String(value ?? "");
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csvResponse(rows: (string | number)[][], filename: string): Response {
  const body = "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
}

export async function GET(req: NextRequest) {
  await requirePermission("orders");
  const sp = req.nextUrl.searchParams;
  const q = (sp.get("q") ?? "").trim().slice(0, 200);
  const statusRaw = sp.get("status") ?? "";
  const status = statusRaw === "PAID" || statusRaw === "REFUNDED" ? statusRaw : "";
  const type = sp.get("type") === "revenue" ? "revenue" : "orders";

  const where: Prisma.OrderWhereInput = {};
  if (status) where.status = status;
  if (q) {
    where.OR = [
      { email: { contains: q.toLowerCase() } },
      { email: { contains: q } },
      { id: q },
      { stripeSessionId: { contains: q } },
    ];
  }

  const stamp = new Date().toISOString().slice(0, 10);

  if (type === "revenue") {
    // Tagesumsatz aus bezahlten Bestellungen (Rückerstattungen zählen nicht als Umsatz).
    const orders = await db.order.findMany({
      where: { ...where, status: "PAID" },
      orderBy: { createdAt: "asc" },
      select: { totalCents: true, createdAt: true },
    });
    const byDay = new Map<string, { count: number; cents: number }>();
    for (const o of orders) {
      const day = o.createdAt.toISOString().slice(0, 10);
      const agg = byDay.get(day) ?? { count: 0, cents: 0 };
      agg.count += 1;
      agg.cents += o.totalCents;
      byDay.set(day, agg);
    }
    const rows: (string | number)[][] = [["Datum", "Bestellungen", "Umsatz EUR"]];
    let totalCount = 0;
    let totalCents = 0;
    for (const [day, agg] of [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      rows.push([day, agg.count, eur(agg.cents)]);
      totalCount += agg.count;
      totalCents += agg.cents;
    }
    rows.push(["Gesamt", totalCount, eur(totalCents)]);
    return csvResponse(rows, `umsatz-${stamp}.csv`);
  }

  // Volle Bestell-Liste.
  const orders = await db.order.findMany({
    where,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      userId: true,
      status: true,
      couponCode: true,
      totalCents: true,
      discountCents: true,
      tierDiscountCents: true,
      balanceUsedCents: true,
      createdAt: true,
      _count: { select: { items: true } },
    },
  });

  const rows: (string | number)[][] = [
    [
      "Datum",
      "Bestell-ID",
      "E-Mail",
      "Konto",
      "Status",
      "Gutschein",
      "Artikel",
      "Rabatt EUR",
      "Stufenrabatt EUR",
      "Guthaben EUR",
      "Summe EUR",
    ],
  ];
  for (const o of orders) {
    rows.push([
      o.createdAt.toISOString(),
      o.id,
      o.email,
      o.userId ? "ja" : "nein",
      o.status,
      o.couponCode ?? "",
      o._count.items,
      eur(o.discountCents),
      eur(o.tierDiscountCents),
      eur(o.balanceUsedCents),
      eur(o.totalCents),
    ]);
  }
  return csvResponse(rows, `bestellungen-${stamp}.csv`);
}
