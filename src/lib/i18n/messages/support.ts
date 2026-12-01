// Namespace "support" – Deutsch ist die Quelle; en/fr müssen exakt dieselben Schlüssel haben
// (durch den Typ `typeof de` vom Compiler geprüft). Von den jeweiligen Subagents gefüllt.

const de = {
  _ns: "support",
};

const en: typeof de = {
  _ns: "support",
};

const fr: typeof de = {
  _ns: "support",
};

export default { de, en, fr };
