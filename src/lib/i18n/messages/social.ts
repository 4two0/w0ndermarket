// Namespace "social" – Deutsch ist die Quelle; en/fr müssen exakt dieselben Schlüssel haben
// (durch den Typ `typeof de` vom Compiler geprüft). Von den jeweiligen Subagents gefüllt.

const de = {
  _ns: "social",
};

const en: typeof de = {
  _ns: "social",
};

const fr: typeof de = {
  _ns: "social",
};

export default { de, en, fr };
