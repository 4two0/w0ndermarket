// Kern der Übersetzung: Pfad-Typen, Interpolation ({name}), Plural (Intl.PluralRules)
// und einfache Rich-Texte (<link>…</link>). Rein funktional – nutzbar auf Server und Client.

import { createElement, Fragment, type ReactNode } from "react";
import { INTL_TAGS, type Locale } from "./config";

/** Plural-Nachricht: "one" für Einzahl (im Französischen auch 0), "other" für alles andere. */
export type PluralMessage = { one: string; other: string };

type Leaf = string | PluralMessage;

/** Alle Punkt-Pfade eines Wörterbuchs, die auf einen Text (oder eine Plural-Nachricht) zeigen. */
export type MessagePath<T> = {
  [K in keyof T & string]: T[K] extends Leaf ? K : `${K}.${MessagePath<T[K]>}`;
}[keyof T & string];

export type MessageVars = Record<string, string | number>;

/** Rich-Text-Tags: <name>Inhalt</name> wird durch tags.name(Inhalt) ersetzt. */
export type RichTags = Record<string, (chunks: string) => ReactNode>;

export interface Translator<T> {
  <K extends MessagePath<T>>(key: K, vars?: MessageVars): string;
  rich<K extends MessagePath<T>>(key: K, tags: RichTags, vars?: MessageVars): ReactNode;
}

function isPlural(v: unknown): v is PluralMessage {
  return !!v && typeof v === "object" && typeof (v as PluralMessage).other === "string";
}

function lookup(dict: unknown, key: string): unknown {
  let node: unknown = dict;
  for (const part of key.split(".")) {
    if (!node || typeof node !== "object") return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

export function createTranslator<T>(locale: Locale, dict: T): Translator<T> {
  const tag = INTL_TAGS[locale];
  const plural = new Intl.PluralRules(tag);
  const number = new Intl.NumberFormat(tag);

  function format(key: string, vars?: MessageVars): string {
    const entry = lookup(dict, key);
    let msg: string;
    if (typeof entry === "string") {
      msg = entry;
    } else if (isPlural(entry)) {
      const count = Number(vars?.count ?? 0);
      msg = plural.select(count) === "one" ? entry.one : entry.other;
    } else {
      return key;
    }
    if (!vars) return msg;
    return msg.replace(/\{(\w+)\}/g, (whole, name: string) => {
      const v = vars[name];
      if (v === undefined) return whole;
      return typeof v === "number" ? number.format(v) : v;
    });
  }

  const t = ((key: string, vars?: MessageVars) => format(key, vars)) as Translator<T>;
  t.rich = (key: string, tags: RichTags, vars?: MessageVars) => renderRich(format(key, vars), tags);
  return t;
}

/** Zerlegt "Text <link>Linktext</link> Text" in React-Knoten (keine Verschachtelung). */
export function renderRich(msg: string, tags: RichTags): ReactNode {
  const parts: ReactNode[] = [];
  const re = /<(\w+)>([\s\S]*?)<\/\1>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(msg))) {
    if (m.index > last) parts.push(msg.slice(last, m.index));
    const render = tags[m[1]];
    parts.push(render ? render(m[2]) : m[2]);
    last = re.lastIndex;
  }
  if (last < msg.length) parts.push(msg.slice(last));
  return createElement(Fragment, null, ...parts);
}
