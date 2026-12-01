import { NextResponse } from "next/server";
import { readPublicImage } from "@/lib/uploads";

// Öffentliche Produktbilder ausliefern: /api/files/<name>
// Private Lieferdateien laufen NICHT über diese Route, sondern über die kauf-geschützte
// Download-Route (vom Commerce-Subagent unter /api/download angelegt).

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { path: string[] } }) {
  const parts = params.path ?? [];
  if (parts.length !== 1) return NextResponse.json({ error: "not found" }, { status: 404 });
  const img = await readPublicImage(parts[0]);
  if (!img) return NextResponse.json({ error: "not found" }, { status: 404 });
  return new NextResponse(new Uint8Array(img.buf), {
    headers: {
      "content-type": img.contentType,
      "cache-control": "public, max-age=86400, immutable",
    },
  });
}
