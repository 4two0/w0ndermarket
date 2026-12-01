"use client";

import { useState } from "react";

// Produktgalerie: großes Hauptbild/-video + Thumbnail-Leiste. Unterstützt hochgeladene
// Bilder (IMAGE), hochgeladene Videos (VIDEO) und eingebettete Videos (EMBED, z. B. YouTube).

export interface GalleryItem {
  id: string;
  kind: string; // "IMAGE" | "VIDEO" | "EMBED"
  url: string;
  /** Nur EMBED: fertige <iframe>-Quelle. */
  embedSrc?: string;
}

interface Props {
  items: GalleryItem[];
  title: string;
  badge?: string | null;
  /** Platzhalter, wenn es keine Medien gibt. */
  color: string;
  initials: string;
  labels: { play: string; image: string; video: string };
}

export default function ProductGallery({ items, title, badge, color, initials, labels }: Props) {
  const [active, setActive] = useState(0);

  if (items.length === 0) {
    return (
      <div className="product-media">
        <div
          className="product-img"
          style={{ background: `linear-gradient(135deg, ${color}, ${color}aa)` }}
        >
          {badge && <span className="tag">{badge}</span>}
          <span className="glyph">{initials}</span>
        </div>
      </div>
    );
  }

  const current = items[Math.min(active, items.length - 1)];

  return (
    <div className="product-media">
      <div className="product-img product-stage">
        {badge && <span className="tag">{badge}</span>}
        {current.kind === "IMAGE" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current.url} alt={title} />
        ) : current.kind === "VIDEO" ? (
          <video src={current.url} controls playsInline className="product-video" />
        ) : (
          <div className="product-embed">
            <iframe
              src={current.embedSrc ?? current.url}
              title={title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        )}
      </div>

      {items.length > 1 && (
        <div className="product-thumbs" role="tablist" aria-label={title}>
          {items.map((m, i) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={i === active}
              className={`product-thumb${i === active ? " active" : ""}`}
              onClick={() => setActive(i)}
              title={m.kind === "IMAGE" ? labels.image : m.kind === "VIDEO" ? labels.video : labels.play}
            >
              {m.kind === "IMAGE" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.url} alt="" />
              ) : m.kind === "VIDEO" ? (
                <video src={m.url} muted playsInline preload="metadata" />
              ) : (
                <span className="product-thumb-play" aria-hidden="true">▶</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
