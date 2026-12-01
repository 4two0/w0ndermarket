import { NextResponse } from "next/server";
import path from "node:path";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { readPrivateFile } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Kauf-geschützter Download der privaten Lieferdatei eines Produkts (/api/download/<productId>).
// Zugriff nur für eingeloggte Käufer: Es muss eine BEZAHLTE Bestellposition für genau dieses
// Produkt beim angemeldeten User geben. Ausgeliefert wird über readPrivateFile (außerhalb /public).

const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  zip: "application/zip",
  rar: "application/vnd.rar",
  "7z": "application/x-7z-compressed",
  txt: "text/plain; charset=utf-8",
  exe: "application/octet-stream",
  json: "application/json",
};

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const productId = (params.id ?? "").trim();
  if (!productId) return NextResponse.json({ error: "not found" }, { status: 404 });

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const product = await db.product.findUnique({
    where: { id: productId },
    select: { deliveryFile: true, title: true },
  });
  if (!product?.deliveryFile) return NextResponse.json({ error: "not found" }, { status: 404 });

  // Kauf-Gate: mindestens eine bezahlte Bestellposition dieses Produkts beim User.
  const owned = await db.orderItem.findFirst({
    where: { productId, order: { userId: user.id, status: "PAID" } },
    select: { id: true },
  });
  if (!owned) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const buf = await readPrivateFile(product.deliveryFile);
  if (!buf) return NextResponse.json({ error: "not found" }, { status: 404 });

  const ext = path.extname(product.deliveryFile).slice(1).toLowerCase();
  const contentType = CONTENT_TYPES[ext] ?? "application/octet-stream";
  const safeTitle = (product.title || "download").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 60) || "download";
  const filename = ext ? `${safeTitle}.${ext}` : safeTitle;

  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "content-type": contentType,
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "private, no-store",
    },
  });
}
