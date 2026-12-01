// Alle Wörterbücher, nach Sprache zusammengesetzt. Nur auf dem Server importieren
// (Client Components bekommen die Texte der aktuellen Sprache über den I18nProvider).

import type { Locale } from "../config";
import common from "./common";
import shop from "./shop";
import auth from "./auth";
import account from "./account";
import admin from "./admin";

export type Messages = {
  common: typeof common.de;
  shop: typeof shop.de;
  auth: typeof auth.de;
  account: typeof account.de;
  admin: typeof admin.de;
};

export type Namespace = keyof Messages;

function build(locale: Locale): Messages {
  return {
    common: common[locale],
    shop: shop[locale],
    auth: auth[locale],
    account: account[locale],
    admin: admin[locale],
  };
}

export const messages: Record<Locale, Messages> = {
  de: build("de"),
  en: build("en"),
  fr: build("fr"),
};
