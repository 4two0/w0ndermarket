// Namespace "adminx" – Deutsch ist die Quelle; en/fr müssen exakt dieselben Schlüssel haben
// (durch den Typ `typeof de` vom Compiler geprüft). Von den jeweiligen Subagents gefüllt.

const de = {
  _ns: "adminx",
};

const en: typeof de = {
  _ns: "adminx",
};

const fr: typeof de = {
  _ns: "adminx",
};

export default { de, en, fr };
