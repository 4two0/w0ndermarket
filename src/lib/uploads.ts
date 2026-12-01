import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import path from "node:path";

// Datei-Uploads (Produktbilder/-videos, Lieferdateien). Dateien liegen außerhalb von /public,
// damit Lieferdateien zugriffsgeschützt bleiben; ausgeliefert wird über Route-Handler:
//   /api/files/<name>        – öffentliche Produktbilder und -videos
//   /api/download/<id>       – private Lieferdateien (nur für Käufer)

const DATA_DIR = path.join(process.cwd(), "data");
export const PUBLIC_UPLOAD_DIR = path.join(DATA_DIR, "uploads", "public");
export const PRIVATE_UPLOAD_DIR = path.join(DATA_DIR, "uploads", "private");

// [SECURITY] SVG wird bewusst NICHT akzeptiert: eine same-origin ausgelieferte SVG kann
// eingebettetes JavaScript enthalten (Stored-XSS). Nur Rasterformate zulassen.
const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

const VIDEO_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
};

// Ausgeliefert werden dürfen nur diese Endungen (Allowlist für /api/files).
const SERVE_CONTENT_TYPE: Record<string, string> = Object.fromEntries(
  [...Object.entries(IMAGE_TYPES), ...Object.entries(VIDEO_TYPES)].map(([ct, ext]) => [ext, ct]),
);

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
// Server-nginx erlaubt 20 MB pro Request; 18 MB lässt etwas Luft. Längere Videos als
// YouTube-/Vimeo-Link einbetten (kind="EMBED"), das spart Speicher und lädt schneller.
const MAX_VIDEO_BYTES = 18 * 1024 * 1024; // 18 MB
const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB (private Lieferdatei)

function randomName(ext: string): string {
  return `${Date.now().toString(36)}-${randomBytes(8).toString("hex")}.${ext}`;
}

/** Nur den Basisnamen zulassen – schützt vor Path-Traversal (../). */
export function safeName(name: string): string | null {
  const base = path.basename(name);
  return base && !base.includes("..") && base === name ? base : null;
}

export type MediaKind = "IMAGE" | "VIDEO" | "EMBED";

export interface SavedFile {
  name: string;
  url: string;
  bytes: number;
}

export interface SavedMedia extends SavedFile {
  kind: Exclude<MediaKind, "EMBED">;
}

async function writePublic(file: File, ext: string): Promise<SavedFile> {
  await mkdir(PUBLIC_UPLOAD_DIR, { recursive: true });
  const name = randomName(ext);
  const buf = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(PUBLIC_UPLOAD_DIR, name), buf);
  return { name, url: `/api/files/${name}`, bytes: buf.length };
}

/** Produktbild speichern (öffentlich auslieferbar). Gibt die /api/files-URL zurück. */
export async function savePublicImage(file: File): Promise<SavedFile> {
  const ext = IMAGE_TYPES[file.type];
  if (!ext) throw new Error("Nicht unterstütztes Bildformat (erlaubt: PNG, JPG, WEBP, GIF).");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("Bild ist zu groß (max. 5 MB).");
  return writePublic(file, ext);
}

/** Produktbild ODER -video speichern (für die Galerie). */
export async function savePublicMedia(file: File): Promise<SavedMedia> {
  if (IMAGE_TYPES[file.type]) {
    if (file.size > MAX_IMAGE_BYTES) throw new Error("Bild ist zu groß (max. 5 MB).");
    return { ...(await writePublic(file, IMAGE_TYPES[file.type])), kind: "IMAGE" };
  }
  if (VIDEO_TYPES[file.type]) {
    if (file.size > MAX_VIDEO_BYTES)
      throw new Error("Video ist zu groß (max. 18 MB). Längere Videos als YouTube-/Vimeo-Link einbetten.");
    return { ...(await writePublic(file, VIDEO_TYPES[file.type])), kind: "VIDEO" };
  }
  throw new Error("Nicht unterstütztes Format (Bilder: PNG/JPG/WEBP/GIF, Videos: MP4/WEBM).");
}

/** Externe Video-URL prüfen (YouTube/Vimeo) und normalisieren. Gibt null zurück, wenn ungültig. */
export function normalizeEmbedUrl(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\./, "");
  const allowed = ["youtube.com", "youtu.be", "m.youtube.com", "vimeo.com", "player.vimeo.com"];
  if (!allowed.includes(host)) return null;
  return u.toString();
}

/** YouTube/Vimeo-Watch-URL → Embed-URL für ein <iframe>. Fallback: Original-URL. */
export function toEmbedSrc(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = u.pathname.slice(1);
      return id ? `https://www.youtube.com/embed/${id}` : url;
    }
    if (host === "youtube.com" || host === "m.youtube.com") {
      const id = u.searchParams.get("v");
      return id ? `https://www.youtube.com/embed/${id}` : url;
    }
    if (host === "vimeo.com") {
      const id = u.pathname.split("/").filter(Boolean)[0];
      return id ? `https://player.vimeo.com/video/${id}` : url;
    }
  } catch {
    /* ignore */
  }
  return url;
}

export async function savePrivateFile(file: File): Promise<SavedFile> {
  if (file.size > MAX_FILE_BYTES) throw new Error("Datei ist zu groß (max. 50 MB).");
  await mkdir(PRIVATE_UPLOAD_DIR, { recursive: true });
  const ext = path.extname(file.name).replace(/[^a-zA-Z0-9]/g, "").slice(0, 8) || "bin";
  const name = randomName(ext);
  const buf = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(PRIVATE_UPLOAD_DIR, name), buf);
  return { name, url: name, bytes: buf.length };
}

/** Öffentliche Datei (Bild/Video) lesen; nur Endungen aus der Allowlist werden bedient. */
export async function readPublicFile(name: string): Promise<{ buf: Buffer; contentType: string } | null> {
  const safe = safeName(name);
  if (!safe) return null;
  const ext = path.extname(safe).slice(1).toLowerCase();
  const contentType = SERVE_CONTENT_TYPE[ext];
  if (!contentType) return null; // unbekannte/unerlaubte Endung nie ausliefern
  try {
    const buf = await readFile(path.join(PUBLIC_UPLOAD_DIR, safe));
    return { buf, contentType };
  } catch {
    return null;
  }
}

/** @deprecated Alias für readPublicFile (Bilder). */
export const readPublicImage = readPublicFile;

export async function readPrivateFile(name: string): Promise<Buffer | null> {
  const safe = safeName(name);
  if (!safe) return null;
  try {
    return await readFile(path.join(PRIVATE_UPLOAD_DIR, safe));
  } catch {
    return null;
  }
}

/** Öffentliche Datei (Bild/Video) löschen. Nur wenn es eine lokale /api/files-Datei ist. */
export async function deletePublicFile(nameOrUrl: string): Promise<void> {
  const name = nameOrUrl.startsWith("/api/files/") ? nameOrUrl.slice("/api/files/".length) : nameOrUrl;
  const safe = safeName(name);
  if (!safe) return;
  await unlink(path.join(PUBLIC_UPLOAD_DIR, safe)).catch(() => {});
}

/** @deprecated Alias für deletePublicFile. */
export const deletePublicImage = deletePublicFile;
