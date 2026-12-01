import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import path from "node:path";

// Datei-Uploads (Produktbilder, Lieferdateien). Dateien liegen außerhalb von /public,
// damit Lieferdateien zugriffsgeschützt bleiben; ausgeliefert wird über Route-Handler:
//   /api/files/<name>        – öffentliche Produktbilder
//   /api/files/private/<id>  – nur für Käufer (Download nach Kauf)

const DATA_DIR = path.join(process.cwd(), "data");
export const PUBLIC_UPLOAD_DIR = path.join(DATA_DIR, "uploads", "public");
export const PRIVATE_UPLOAD_DIR = path.join(DATA_DIR, "uploads", "private");

const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB

function randomName(ext: string): string {
  return `${Date.now().toString(36)}-${randomBytes(8).toString("hex")}.${ext}`;
}

/** Nur den Basisnamen zulassen – schützt vor Path-Traversal (../). */
export function safeName(name: string): string | null {
  const base = path.basename(name);
  return base && !base.includes("..") && base === name ? base : null;
}

export interface SavedFile {
  name: string;
  url: string;
  bytes: number;
}

/** Produktbild speichern (öffentlich auslieferbar). Gibt die /api/files-URL zurück. */
export async function savePublicImage(file: File): Promise<SavedFile> {
  const ext = IMAGE_TYPES[file.type];
  if (!ext) throw new Error("Nicht unterstütztes Bildformat (erlaubt: PNG, JPG, WEBP, GIF, SVG).");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("Bild ist zu groß (max. 5 MB).");
  await mkdir(PUBLIC_UPLOAD_DIR, { recursive: true });
  const name = randomName(ext);
  const buf = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(PUBLIC_UPLOAD_DIR, name), buf);
  return { name, url: `/api/files/${name}`, bytes: buf.length };
}

/** Lieferdatei speichern (privat, nur nach Kauf). Gibt den internen Dateinamen zurück. */
export async function savePrivateFile(file: File): Promise<SavedFile> {
  if (file.size > MAX_FILE_BYTES) throw new Error("Datei ist zu groß (max. 50 MB).");
  await mkdir(PRIVATE_UPLOAD_DIR, { recursive: true });
  const ext = path.extname(file.name).replace(/[^a-zA-Z0-9]/g, "").slice(0, 8) || "bin";
  const name = randomName(ext);
  const buf = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(PRIVATE_UPLOAD_DIR, name), buf);
  return { name, url: name, bytes: buf.length };
}

export async function readPublicImage(name: string): Promise<{ buf: Buffer; contentType: string } | null> {
  const safe = safeName(name);
  if (!safe) return null;
  try {
    const buf = await readFile(path.join(PUBLIC_UPLOAD_DIR, safe));
    const ext = path.extname(safe).slice(1);
    const ct = Object.entries(IMAGE_TYPES).find(([, e]) => e === ext)?.[0] ?? "application/octet-stream";
    return { buf, contentType: ct };
  } catch {
    return null;
  }
}

export async function readPrivateFile(name: string): Promise<Buffer | null> {
  const safe = safeName(name);
  if (!safe) return null;
  try {
    return await readFile(path.join(PRIVATE_UPLOAD_DIR, safe));
  } catch {
    return null;
  }
}

export async function deletePublicImage(name: string): Promise<void> {
  const safe = safeName(name);
  if (!safe) return;
  await unlink(path.join(PUBLIC_UPLOAD_DIR, safe)).catch(() => {});
}
