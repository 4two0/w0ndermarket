"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import { saveSettings } from "@/lib/admin-actions";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { useT } from "@/lib/i18n/client";
import FormMessage from "./FormMessage";
import SubmitButton from "./SubmitButton";

type LangMap = Record<Locale, string>;

export type TierRow = { name: string; minSpent: string; percentOff: string };

export type SettingsValues = {
  bannerEnabled: boolean;
  bannerText: LangMap;
  heroSubtitle: LangMap;
  discordInvite: string;
  discordLogin: boolean;
  discordGuildId: string;
  discordVerifyRoleId: string;
  guestCheckout: boolean;
  referralReward: string;
  referralFriend: string;
  lowStockThreshold: string;
  tiers: TierRow[];
};

export default function SettingsForm({ initial }: { initial: SettingsValues }) {
  const tx = useT("adminx");
  const [state, formAction] = useFormState(saveSettings, null);
  const [tiers, setTiers] = useState<TierRow[]>(initial.tiers.length ? initial.tiers : [{ name: "", minSpent: "", percentOff: "" }]);

  function updateTier(i: number, patch: Partial<TierRow>) {
    setTiers((list) => list.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));
  }
  function addTier() {
    setTiers((list) => [...list, { name: "", minSpent: "", percentOff: "" }]);
  }
  function removeTier(i: number) {
    setTiers((list) => list.filter((_, idx) => idx !== i));
  }

  const langLabel = (l: Locale) => tx(`locales.${l}` as "locales.de");

  return (
    <form action={formAction} className="a-form">
      <fieldset className="a-card">
        <legend>{tx("settings.bannerLegend")}</legend>
        <label className="a-check">
          <input name="bannerEnabled" type="checkbox" defaultChecked={initial.bannerEnabled} />
          <span>{tx("settings.bannerEnabled")}</span>
        </label>
        <div className="a-form-grid">
          {LOCALES.map((l) => (
            <label className="a-field" key={l}>
              <span>{tx("settings.bannerText")} · {langLabel(l)}</span>
              <input name={`bannerText_${l}`} className="a-input" defaultValue={initial.bannerText[l]} maxLength={300} />
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="a-card">
        <legend>{tx("settings.heroLegend")}</legend>
        <div className="a-form-grid">
          {LOCALES.map((l) => (
            <label className="a-field" key={l}>
              <span>{tx("settings.heroSubtitle")} · {langLabel(l)}</span>
              <input name={`heroSubtitle_${l}`} className="a-input" defaultValue={initial.heroSubtitle[l]} maxLength={300} />
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="a-card">
        <legend>{tx("settings.discordLegend")}</legend>
        <div className="a-form-grid">
          <label className="a-field a-span-2">
            <span>{tx("settings.discordInvite")}</span>
            <input name="discordInvite" type="url" className="a-input" defaultValue={initial.discordInvite} placeholder="https://discord.gg/…" maxLength={200} />
            <small className="a-hint">{tx("settings.discordInviteHint")}</small>
          </label>
          <label className="a-check a-span-2">
            <input name="discordLoginEnabled" type="checkbox" defaultChecked={initial.discordLogin} />
            <span>{tx("settings.discordLogin")}</span>
          </label>
          <label className="a-field">
            <span>{tx("settings.discordGuild")}</span>
            <input name="discordGuildId" className="a-input a-mono" defaultValue={initial.discordGuildId} inputMode="numeric" pattern="\d*" maxLength={25} />
            <small className="a-hint">{tx("settings.discordIdHint")}</small>
          </label>
          <label className="a-field">
            <span>{tx("settings.discordRole")}</span>
            <input name="discordVerifyRoleId" className="a-input a-mono" defaultValue={initial.discordVerifyRoleId} inputMode="numeric" pattern="\d*" maxLength={25} />
            <small className="a-hint">{tx("settings.discordIdHint")}</small>
          </label>
        </div>
      </fieldset>

      <fieldset className="a-card">
        <legend>{tx("settings.checkoutLegend")}</legend>
        <label className="a-check">
          <input name="guestCheckout" type="checkbox" defaultChecked={initial.guestCheckout} />
          <span>{tx("settings.guestCheckout")}</span>
        </label>
      </fieldset>

      <fieldset className="a-card">
        <legend>{tx("settings.referralLegend")}</legend>
        <div className="a-form-grid">
          <label className="a-field">
            <span>{tx("settings.referralReward")}</span>
            <div className="a-input-affix">
              <input name="referralReward" className="a-input a-num" defaultValue={initial.referralReward} inputMode="decimal" pattern="\d{1,7}([.,]\d{1,2})?" placeholder="0" />
              <span aria-hidden="true">€</span>
            </div>
          </label>
          <label className="a-field">
            <span>{tx("settings.referralFriend")}</span>
            <div className="a-input-affix">
              <input name="referralFriend" className="a-input a-num" defaultValue={initial.referralFriend} inputMode="decimal" pattern="\d{1,7}([.,]\d{1,2})?" placeholder="0" />
              <span aria-hidden="true">€</span>
            </div>
          </label>
        </div>
      </fieldset>

      <fieldset className="a-card">
        <legend>{tx("settings.stockLegend")}</legend>
        <label className="a-field">
          <span>{tx("settings.lowStock")}</span>
          <input name="lowStockThreshold" type="number" min={0} step={1} className="a-input a-num" defaultValue={initial.lowStockThreshold} inputMode="numeric" />
          <small className="a-hint">{tx("settings.lowStockHint")}</small>
        </label>
      </fieldset>

      <fieldset className="a-card">
        <legend>{tx("settings.tiersLegend")}</legend>
        <small className="a-hint">{tx("settings.tiersHint")}</small>
        <div className="a-variant-rows">
          {tiers.map((row, i) => (
            <div className="a-form-grid" key={i} style={{ alignItems: "end" }}>
              <label className="a-field">
                <span>{tx("settings.tierName")}</span>
                <input name="tier_name" className="a-input" value={row.name} onChange={(e) => updateTier(i, { name: e.target.value })} maxLength={40} />
              </label>
              <label className="a-field">
                <span>{tx("settings.tierMinSpent")}</span>
                <div className="a-input-affix">
                  <input name="tier_min" className="a-input a-num" value={row.minSpent} onChange={(e) => updateTier(i, { minSpent: e.target.value })} inputMode="decimal" pattern="\d{1,7}([.,]\d{1,2})?" placeholder="0" />
                  <span aria-hidden="true">€</span>
                </div>
              </label>
              <label className="a-field">
                <span>{tx("settings.tierPercent")}</span>
                <input name="tier_pct" type="number" min={0} max={100} step={1} className="a-input a-num" value={row.percentOff} onChange={(e) => updateTier(i, { percentOff: e.target.value })} inputMode="numeric" />
              </label>
              <div className="a-field">
                <span>&nbsp;</span>
                <button type="button" className="a-btn a-btn-sm a-btn-ghost" onClick={() => removeTier(i)}>{tx("settings.tierRemove")}</button>
              </div>
            </div>
          ))}
        </div>
        <div className="a-form-actions">
          <button type="button" className="a-btn a-btn-sm" onClick={addTier}>{tx("settings.tierAdd")}</button>
        </div>
      </fieldset>

      <div className="a-form-actions">
        <SubmitButton className="a-btn a-btn-primary" pendingText={tx("common.saving")}>
          {tx("settings.saveBtn")}
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
