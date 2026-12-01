// Namespace "home" – Deutsch ist die Quelle; en/fr müssen exakt dieselben Schlüssel haben
// (durch den Typ `typeof de` vom Compiler geprüft). Von den jeweiligen Subagents gefüllt.

const de = {
  _ns: "home",
};

const en: typeof de = {
  _ns: "home",
};

const fr: typeof de = {
  _ns: "home",
};

export default { de, en, fr };
