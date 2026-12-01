"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import { createProduct, updateProduct } from "@/lib/admin-actions";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

export type ProductFormValues = {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  price: string;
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
          <input name="category" className="a-input" list="a-categories" defaultValue={initial.category} required maxLength={60} placeholder="z. B. Mod-Menüs" />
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

        <label className="a-field">
          <span>Preis in EUR *</span>
          <div className="a-input-affix">
            <input name="price" className="a-input a-num" defaultValue={initial.price} required inputMode="decimal" placeholder="12,99" pattern="\d{1,7}([.,]\d{1,2})?" />
            <span aria-hidden="true">€</span>
          </div>
        </label>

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
