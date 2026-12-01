"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import {
  createProduct,
  updateProduct,
  uploadProductImage,
  removeProductImage,
  uploadProductFile,
  removeProductFile,
  addProductMedia,
  addProductEmbed,
  removeProductMedia,
} from "@/lib/admin-actions";
import { DURATIONS, defaultDurationsFor, type DurationCode } from "@/lib/durations";
import { MIRAGE_TIERS } from "@/lib/mirage-tiers";
import { useDurationLabel, useT } from "@/lib/i18n/client";
import ConfirmAction from "./ConfirmAction";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";
import MediaReorder from "./MediaReorder";

const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif";
const MEDIA_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm";

/** Eine Zeile im Laufzeiten-Abschnitt (eine pro Laufzeit, immer alle vier). */
export type VariantFormValue = {
  duration: DurationCode;
  /** Variante existiert bzw. soll angeboten werden. */
  offered: boolean;
  price: string;
  active: boolean;
  /** Freie bzw. gesamte Keys und Verkäufe – bestimmen, ob Entfernen nur deaktiviert. */
  availableKeys: number;
  totalKeys: number;
  sold: number;
  /** [MIRAGE] Mirage-Tier dieser Laufzeit ("" = keins / aus dem Pool liefern). */
  mirageTier: string;
};

export type ProductFormValues = {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  variants: VariantFormValue[];
  color: string;
  badge: string;
  features: string;
  active: boolean;
  sortOrder: number;
  // Neu: Beschreibung, Lieferhinweis, Bild und Lieferdatei (alle optional).
  description?: string;
  deliveryNote?: string;
  /** [MIRAGE] Reseller product_ref ("" = Produkt nutzt den lokalen Key-Pool). */
  mirageProductRef?: string;
  imageUrl?: string | null;
  deliveryFile?: string | null;
  // Galerie: mehrere Bilder/Videos + eingebettete Videos.
  media?: { id: string; kind: string; url: string }[];
};

type Props = {
  mode: "create" | "edit";
  initial: ProductFormValues;
  categories: string[];
  notice?: string;
};

export default function ProductForm({ mode, initial, categories, notice }: Props) {
  const [state, formAction] = useFormState(mode === "create" ? createProduct : updateProduct, null);
  const t = useT("admin");
  const tx = useT("adminx");
  const durationLabel = useDurationLabel();
  const [color, setColor] = useState(initial.color);
  const [title, setTitle] = useState(initial.title);
  const [badge, setBadge] = useState(initial.badge);
  const [mirageRef, setMirageRef] = useState(initial.mirageProductRef ?? "");
  const [variants, setVariants] = useState<VariantFormValue[]>(initial.variants);
  // Beim Anlegen: Standard-Laufzeiten folgen der Kategorie, bis der Admin selbst etwas ändert.
  const [variantsTouched, setVariantsTouched] = useState(mode === "edit");

  function updateVariant(duration: DurationCode, patch: Partial<VariantFormValue>) {
    setVariantsTouched(true);
    setVariants((list) => list.map((v) => (v.duration === duration ? { ...v, ...patch } : v)));
  }

  function onCategoryChange(category: string) {
    if (variantsTouched) return;
    const defaults = defaultDurationsFor(category);
    setVariants((list) =>
      list.map((v) => {
        const on = defaults.includes(v.duration);
        return { ...v, offered: on, active: on ? true : v.active };
      })
    );
  }
  const shown = state ?? (notice ? { ok: true, message: notice } : null);

  return (
    <>
      <form action={formAction} className="a-form a-product-form">
        <div className="a-form-grid">
          {mode === "create" ? (
            <label className="a-field">
              <span>{t("form.idLabel")}</span>
              <input
                name="id"
                className="a-input a-mono"
                defaultValue={initial.id}
                required
                maxLength={60}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                placeholder={t("form.idPlaceholder")}
                autoComplete="off"
                spellCheck={false}
              />
              <small className="a-hint">{t("form.idHint")}</small>
            </label>
          ) : (
            <div className="a-field">
              <span>{t("form.idLabelReadonly")}</span>
              <input type="hidden" name="id" value={initial.id} />
              <code className="a-input a-mono a-readonly">{initial.id}</code>
              <small className="a-hint">{t("form.idReadonlyHint")}</small>
            </div>
          )}

          <label className="a-field">
            <span>{t("form.category")}</span>
            <input name="category" className="a-input" list="a-categories" defaultValue={initial.category} onChange={(e) => onCategoryChange(e.target.value)} required maxLength={60} placeholder={t("form.categoryPlaceholder")} />
            <datalist id="a-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>

          <label className="a-field a-span-2">
            <span>{t("form.title")}</span>
            <input name="title" className="a-input" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} />
          </label>

          <label className="a-field a-span-2">
            <span>{t("form.subtitle")}</span>
            <input name="subtitle" className="a-input" defaultValue={initial.subtitle} maxLength={240} />
          </label>

          <label className="a-field a-span-2">
            <span>{tx("product.description")}</span>
            <textarea name="description" className="a-input" rows={5} defaultValue={initial.description ?? ""} maxLength={5000} />
            <small className="a-hint">{tx("product.descriptionHint")}</small>
          </label>

          <label className="a-field a-span-2">
            <span>{tx("product.deliveryNote")}</span>
            <textarea name="deliveryNote" className="a-input" rows={4} defaultValue={initial.deliveryNote ?? ""} maxLength={5000} />
            <small className="a-hint">{tx("product.deliveryNoteHint")}</small>
          </label>

          <fieldset className="a-variants a-span-2">
            <legend>{t("form.variantsLegend")}</legend>
            <small className="a-hint">{t("form.variantsHint")}</small>
            <div className="a-variant-rows">
              {DURATIONS.map((code) => {
                const v = variants.find((x) => x.duration === code)!;
                const label = durationLabel(code);
                const locked = v.totalKeys > 0 || v.sold > 0;
                return (
                  <div key={code} className={`a-variant-row${v.offered ? "" : " is-off"}`}>
                    <label className="a-check a-variant-name">
                      <input
                        type="checkbox"
                        name={`variant_${code}_offered`}
                        checked={v.offered}
                        onChange={(e) => updateVariant(code, { offered: e.target.checked })}
                      />
                      <span>
                        {label}
                        <small className="a-hint a-variant-sub">{t("form.offered")}</small>
                      </span>
                    </label>
                    <div className="a-field a-variant-price">
                      <div className="a-input-affix">
                        <input
                          name={`variant_${code}_price`}
                          className="a-input a-num"
                          value={v.price}
                          onChange={(e) => updateVariant(code, { price: e.target.value })}
                          required={v.offered}
                          disabled={!v.offered}
                          inputMode="decimal"
                          placeholder={t("form.pricePlaceholder")}
                          pattern="\d{1,7}([.,]\d{1,2})?"
                          aria-label={t("form.priceAria", { duration: label })}
                        />
                        <span aria-hidden="true">€</span>
                      </div>
                    </div>
                    <label className="a-check a-variant-active">
                      <input
                        type="checkbox"
                        name={`variant_${code}_active`}
                        checked={v.active}
                        disabled={!v.offered}
                        onChange={(e) => updateVariant(code, { active: e.target.checked })}
                      />
                      <span>{t("form.active")}</span>
                    </label>
                    <small className="a-hint a-variant-meta">
                      {mode === "edit" && (v.offered || locked)
                        ? `${t("form.variantMeta", { available: v.availableKeys, sold: v.sold })}${!v.offered && locked ? t("form.variantOnlyDeactivated") : ""}`
                        : ""}
                    </small>
                  </div>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="a-variants a-span-2">
            <legend>{tx("product.mirageLegend")}</legend>
            <small className="a-hint">{tx("product.mirageHint")}</small>
            <label className="a-field" style={{ marginTop: "0.5rem" }}>
              <span>{tx("product.mirageRef")}</span>
              <input
                name="mirageProductRef"
                className="a-input a-mono"
                value={mirageRef}
                onChange={(e) => setMirageRef(e.target.value)}
                maxLength={100}
                pattern="[A-Za-z0-9._-]*"
                placeholder={tx("product.mirageRefPlaceholder")}
                autoComplete="off"
                spellCheck={false}
              />
              <small className="a-hint">{tx("product.mirageRefHint")}</small>
            </label>
            {mirageRef.trim() ? (
              <div className="a-variant-rows" style={{ marginTop: "0.5rem" }}>
                {DURATIONS.map((code) => {
                  const v = variants.find((x) => x.duration === code)!;
                  if (!v.offered) return null;
                  const label = durationLabel(code);
                  return (
                    <label className="a-field" key={code}>
                      <span>{tx("product.mirageTierFor", { duration: label })}</span>
                      <select
                        name={`variant_${code}_mirageTier`}
                        className="a-input"
                        value={v.mirageTier}
                        onChange={(e) => updateVariant(code, { mirageTier: e.target.value })}
                      >
                        <option value="">{tx("product.mirageTierNone")}</option>
                        {MIRAGE_TIERS.map((tier) => (
                          <option key={tier} value={tier}>
                            {tx(`product.tier.${tier}`)}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                })}
              </div>
            ) : null}
          </fieldset>

          <label className="a-field">
            <span>{t("form.sortOrder")}</span>
            <input name="sortOrder" type="number" step={1} className="a-input a-num" defaultValue={initial.sortOrder} />
            <small className="a-hint">{t("form.sortOrderHint")}</small>
          </label>

          <label className="a-field">
            <span>{t("form.color")}</span>
            <div className="a-color-row">
              <input name="color" type="color" className="a-color" value={color} onChange={(e) => setColor(e.target.value)} />
              <code className="a-mono">{color}</code>
            </div>
          </label>

          <label className="a-field">
            <span>{t("form.badge")}</span>
            <input name="badge" className="a-input" value={badge} onChange={(e) => setBadge(e.target.value)} maxLength={30} placeholder={t("form.badgePlaceholder")} />
          </label>

          <label className="a-field a-span-2">
            <span>{t("form.features")}</span>
            <textarea name="features" className="a-input" rows={6} defaultValue={initial.features} />
          </label>

          <label className="a-check a-span-2">
            <input name="active" type="checkbox" defaultChecked={initial.active} />
            <span>{t("form.activeVisible")}</span>
          </label>
        </div>

        <div className="a-preview" aria-label={t("form.previewAria")}>
          <div className="a-preview-thumb" style={{ background: `linear-gradient(135deg, ${color}, #0b0e18)` }}>
            {badge ? <span className="a-preview-tag">{badge}</span> : null}
            <span>{(title || t("form.previewTitle")).slice(0, 2).toUpperCase()}</span>
          </div>
          <small className="a-hint">{t("form.previewHint")}</small>
        </div>

        <div className="a-form-actions a-span-2">
          <SubmitButton className="a-btn a-btn-primary" pendingText={mode === "create" ? t("form.creating") : t("common.saving")}>
            {mode === "create" ? t("form.create") : t("form.save")}
          </SubmitButton>
        </div>
        <FormMessage state={shown} />
      </form>

      {mode === "edit" ? (
        <section className="a-card">
          <div className="a-card-head">
            <h2>{tx("product.mediaLegend")}</h2>
          </div>
          <div className="a-cols">
            <ImageUpload productId={initial.id} imageUrl={initial.imageUrl ?? null} />
            <DeliveryFileUpload productId={initial.id} fileName={initial.deliveryFile ?? null} />
          </div>
          <GalleryManager productId={initial.id} media={initial.media ?? []} />
        </section>
      ) : (
        <p className="a-hint">{tx("product.afterSaveHint")}</p>
      )}
    </>
  );
}

function ImageUpload({ productId, imageUrl }: { productId: string; imageUrl: string | null }) {
  const tx = useT("adminx");
  const [state, action] = useFormState(uploadProductImage, null);
  return (
    <div className="a-action-block">
      <h3>{tx("product.imageTitle")}</h3>
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt={tx("product.imageCurrent")}
          style={{ display: "block", width: "100%", maxWidth: "180px", height: "auto", borderRadius: "8px", marginBottom: "0.5rem" }}
        />
      ) : (
        <p className="a-muted">{tx("product.imageNone")}</p>
      )}
      <form action={action} className="a-inline a-media-form">
        <input type="hidden" name="id" value={productId} />
        <input type="file" name="image" accept={IMAGE_ACCEPT} required className="a-input" aria-label={tx("product.imageUpload")} />
        <SubmitButton className="a-btn a-btn-primary a-btn-sm" pendingText={tx("common.saving")}>
          {imageUrl ? tx("product.imageReplace") : tx("product.imageUpload")}
        </SubmitButton>
      </form>
      <small className="a-hint">{tx("product.imageHint")}</small>
      {imageUrl ? (
        <ConfirmAction
          action={removeProductImage}
          fields={{ id: productId }}
          label={tx("product.imageRemove")}
          question={tx("product.imageRemoveQ")}
          confirmLabel={tx("product.imageRemove")}
          variant="danger"
          size="sm"
        />
      ) : null}
      <FormMessage state={state} />
    </div>
  );
}

function DeliveryFileUpload({ productId, fileName }: { productId: string; fileName: string | null }) {
  const tx = useT("adminx");
  const [state, action] = useFormState(uploadProductFile, null);
  return (
    <div className="a-action-block">
      <h3>{tx("product.fileTitle")}</h3>
      {fileName ? (
        <p className="a-mono a-ellipsis">{tx("product.fileCurrent")}: <code className="a-key">{fileName}</code></p>
      ) : (
        <p className="a-muted">{tx("product.fileNone")}</p>
      )}
      <form action={action} className="a-inline a-media-form">
        <input type="hidden" name="id" value={productId} />
        <input type="file" name="file" required className="a-input" aria-label={tx("product.fileUpload")} />
        <SubmitButton className="a-btn a-btn-primary a-btn-sm" pendingText={tx("common.saving")}>
          {fileName ? tx("product.fileReplace") : tx("product.fileUpload")}
        </SubmitButton>
      </form>
      <small className="a-hint">{tx("product.fileHint")}</small>
      {fileName ? (
        <ConfirmAction
          action={removeProductFile}
          fields={{ id: productId }}
          label={tx("product.fileRemove")}
          question={tx("product.fileRemoveQ")}
          confirmLabel={tx("product.fileRemove")}
          variant="danger"
          size="sm"
        />
      ) : null}
      <FormMessage state={state} />
    </div>
  );
}

/** Galerie-Verwaltung: mehrere Bilder/Videos hochladen, Videos per Link einbetten, entfernen. */
function GalleryManager({
  productId,
  media,
}: {
  productId: string;
  media: { id: string; kind: string; url: string }[];
}) {
  const tx = useT("adminx");
  const [uploadState, uploadAction] = useFormState(addProductMedia, null);
  const [embedState, embedAction] = useFormState(addProductEmbed, null);
  return (
    <div className="a-action-block" style={{ marginTop: "1rem" }}>
      <h3>{tx("product.galleryTitle")}</h3>
      {media.length === 0 ? (
        <p className="a-muted">{tx("product.galleryNone")}</p>
      ) : (
        <div className="a-gallery-grid">
          {media.map((m, i) => (
            <div key={m.id} className="a-gallery-item">
              {m.kind === "IMAGE" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.url} alt="" className="a-gallery-thumb" />
              ) : m.kind === "VIDEO" ? (
                <video src={m.url} className="a-gallery-thumb" muted playsInline preload="metadata" />
              ) : (
                <div className="a-gallery-embed">▶ {tx("product.galleryEmbed")}</div>
              )}
              <MediaReorder mediaId={m.id} canUp={i > 0} canDown={i < media.length - 1} />
              <ConfirmAction
                action={removeProductMedia}
                fields={{ mediaId: m.id }}
                label={tx("product.galleryRemove")}
                question={tx("product.galleryRemoveQ")}
                confirmLabel={tx("product.galleryRemove")}
                variant="danger"
                size="sm"
              />
            </div>
          ))}
        </div>
      )}

      <form action={uploadAction} className="a-inline a-media-form" style={{ marginTop: "0.75rem" }}>
        <input type="hidden" name="id" value={productId} />
        <input
          type="file"
          name="media"
          accept={MEDIA_ACCEPT}
          multiple
          required
          className="a-input"
          aria-label={tx("product.galleryUpload")}
        />
        <SubmitButton className="a-btn a-btn-primary a-btn-sm" pendingText={tx("common.saving")}>
          {tx("product.galleryUpload")}
        </SubmitButton>
      </form>
      <small className="a-hint">{tx("product.galleryHint")}</small>
      <FormMessage state={uploadState} />

      <form action={embedAction} className="a-inline a-media-form" style={{ marginTop: "0.5rem" }}>
        <input type="hidden" name="id" value={productId} />
        <input
          type="url"
          name="url"
          placeholder={tx("product.galleryEmbedPlaceholder")}
          required
          className="a-input"
          aria-label={tx("product.galleryEmbedAdd")}
        />
        <SubmitButton className="a-btn a-btn-secondary a-btn-sm" pendingText={tx("common.saving")}>
          {tx("product.galleryEmbedAdd")}
        </SubmitButton>
      </form>
      <small className="a-hint">{tx("product.galleryEmbedHint")}</small>
      <FormMessage state={embedState} />
    </div>
  );
}
