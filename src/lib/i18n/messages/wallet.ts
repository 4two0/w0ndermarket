// Namespace "wallet" – Deutsch ist die Quelle; en/fr müssen exakt dieselben Schlüssel haben
// (durch den Typ `typeof de` vom Compiler geprüft). Von den jeweiligen Subagents gefüllt.

const de = {
  _ns: "wallet",
};

const en: typeof de = {
  _ns: "wallet",
};

const fr: typeof de = {
  _ns: "wallet",
};

export default { de, en, fr };
