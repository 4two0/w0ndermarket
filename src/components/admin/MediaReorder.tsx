"use client";

import { useFormState } from "react-dom";
import { reorderProductMedia } from "@/lib/admin-actions";
import { useT } from "@/lib/i18n/client";

// Zwei kleine Pfeil-Buttons, um einen Galerie-Eintrag nach oben/unten zu schieben.
// Jeder Button ist ein eigenes Server-Action-Formular; am Rand ist er deaktiviert.
export default function MediaReorder({
  mediaId,
  canUp,
  canDown,
}: {
  mediaId: string;
  canUp: boolean;
  canDown: boolean;
}) {
  const tx = useT("adminx");
  const [, upAction] = useFormState(reorderProductMedia, null);
  const [, downAction] = useFormState(reorderProductMedia, null);
  return (
    <div className="a-gallery-move">
      <form action={upAction}>
        <input type="hidden" name="mediaId" value={mediaId} />
        <input type="hidden" name="dir" value="up" />
        <button type="submit" className="a-gallery-move-btn" disabled={!canUp} aria-label={tx("product.galleryMoveUp")}>
          ↑
        </button>
      </form>
      <form action={downAction}>
        <input type="hidden" name="mediaId" value={mediaId} />
        <input type="hidden" name="dir" value="down" />
        <button type="submit" className="a-gallery-move-btn" disabled={!canDown} aria-label={tx("product.galleryMoveDown")}>
          ↓
        </button>
      </form>
    </div>
  );
}
