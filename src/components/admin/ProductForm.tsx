"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import { createProduct, updateProduct } from "@/lib/admin-actions";
import { DURATIONS, DURATION_LABELS, defaultDurationsFor, type DurationCode } from "@/lib/durations";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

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
};

type Props = {
  mode: "create" | "edit";
  initial: ProductFormValues;
  categories: string[];
  notice?: string;
};

export default function ProductForm({ mode, initial, categories, notice }: Props) {
  const [state, formAction] = useFormState(mode === "create" ? createProduct : updateProduct, null);
  const [color, setColor] = useState(initial.color);
  const [title, setTitle] = useState(initial.title);
  const [badge, setBadge] = useState(initial.badge);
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
    <form action={formAction} className="a-form a-product-form">
      <div className="a-form-grid">
        {mode === "create" ? (
          <label className="a-field">
            <span>ID / Slug *</span>
            <input
              name="id"
              className="a-input a-mono"
              defaultValue={initial.id}
              required
              maxLength={60}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              placeholder="z. B. mc-full"
              autoComplete="off"
              spellCheck={false}
            />
            <small className="a-hint">Nur Kleinbuchstaben, Ziffern und Bindestriche. Später nicht mehr änderbar.</small>
          </label>
        ) : (
          <div className="a-field">
            <span>ID / Slug</span>
            <input type="hidden" name="id" value={initial.id} />
            <code className="a-input a-mono a-readonly">{initial.id}</code>
            <small className="a-hint">Die ID kann nach dem Anlegen nicht geändert werden.</small>
          </div>
        )}

        <label className="a-field">
          <span>Kategorie *</span>
          <input name="category" className="a-input" list="a-categories" defaultValue={initial.category} onChange={(e) => onCategoryChange(e.target.value)} required maxLength={60} placeholder="z. B. Mod-Menüs" />
          <datalist id="a-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>

        <label className="a-field a-span-2">
          <span>Titel *</span>
          <input name="title" className="a-input" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} />
        </label>

        <label className="a-field a-span-2">
          <span>Untertitel</span>
          <input name="subtitle" className="a-input" defaultValue={initial.subtitle} maxLength={240} />
        </label>

        <fieldset className="a-variants a-span-2">
          <legend>Laufzeiten &amp; Preise *</legend>
          <small className="a-hint">
            Jede Laufzeit hat einen eigenen Preis und einen eigenen Key-Pool. Mindestens eine Laufzeit anbieten.
            Laufzeiten mit Keys oder Bestellungen werden beim Entfernen nur deaktiviert.
          </small>
          <div className="a-variant-rows">
            {DURATIONS.map((code) => {
              const v = variants.find((x) => x.duration === code)!;
              const label = DURATION_LABELS[code];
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
                      <small className="a-hint a-variant-sub">angeboten</small>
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
                        placeholder="12,99"
                        pattern="\d{1,7}([.,]\d{1,2})?"
                        aria-label={`Preis ${label} in EUR`}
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
                    <span>aktiv</span>
                  </label>
                  <small className="a-hint a-variant-meta">
                    {mode === "edit" && (v.offered || locked)
                      ? `${v.availableKeys} frei · ${v.sold}× verkauft${!v.offered && locked ? " · wird nur deaktiviert" : ""}`
                      : ""}
                  </small>
                </div>
              );
            })}
          </div>
        </fieldset>

        <label className="a-field">
          <span>Sortierung</span>
          <input name="sortOrder" type="number" step={1} className="a-input a-num" defaultValue={initial.sortOrder} />
          <small className="a-hint">Kleinere Zahl = weiter oben im Shop.</small>
        </label>

        <label className="a-field">
          <span>Farbe</span>
          <div className="a-color-row">
            <input name="color" type="color" className="a-color" value={color} onChange={(e) => setColor(e.target.value)} />
            <code className="a-mono">{color}</code>
          </div>
        </label>

        <label className="a-field">
          <span>Badge (optional)</span>
          <input name="badge" className="a-input" value={badge} onChange={(e) => setBadge(e.target.value)} maxLength={30} placeholder="z. B. NEU" />
        </label>

        <label className="a-field a-span-2">
          <span>Features (eines pro Zeile)</span>
          <textarea name="features" className="a-input" rows={6} defaultValue={initial.features} />
        </label>

        <label className="a-check a-span-2">
          <input name="active" type="checkbox" defaultChecked={initial.active} />
          <span>Aktiv (im Shop sichtbar)</span>
        </label>
      </div>

      <div className="a-preview" aria-label="Vorschau">
        <div className="a-preview-thumb" style={{ background: `linear-gradient(135deg, ${color}, #0b0e18)` }}>
          {badge ? <span className="a-preview-tag">{badge}</span> : null}
          <span>{(title || "Titel").slice(0, 2).toUpperCase()}</span>
        </div>
        <small className="a-hint">Vorschau der Kachelfarbe</small>
      </div>

      <div className="a-form-actions a-span-2">
        <SubmitButton className="a-btn a-btn-primary" pendingText={mode === "create" ? "Wird angelegt …" : "Wird gespeichert …"}>
          {mode === "create" ? "Produkt anlegen" : "Änderungen speichern"}
        </SubmitButton>
      </div>
      <FormMessage state={shown} />
    </form>
  );
}
