import { NextResponse } from "next/server";
import { readPublicFile } from "@/lib/uploads";

// Öffentliche Produktbilder und -videos ausliefern: /api/files/<name>
// Nur Dateien mit erlaubter Endung (Bild/Video) werden bedient. Private Lieferdateien
// laufen über die kauf-geschützte Route /api/download.

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { path: string[] } }) {
  const parts = params.path ?? [];
  if (parts.length !== 1) return NextResponse.json({ error: "not found" }, { status: 404 });
  const file = await readPublicFile(parts[0]);
  if (!file) return NextResponse.json({ error: "not found" }, { status: 404 });
  return new NextResponse(new Uint8Array(file.buf), {
    headers: {
      "content-type": file.contentType,
      // [SECURITY] Kein MIME-Sniffing, damit nichts als HTML/Script interpretiert wird.
      "x-content-type-options": "nosniff",
      "cache-control": "public, max-age=86400, immutable",
    },
  });
}
