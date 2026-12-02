// Namespace "wallet" – Deutsch ist die Quelle; en/fr müssen exakt dieselben Schlüssel haben
// (durch den Typ `typeof de` vom Compiler geprüft).
// Enthält: Guthaben (Wallet), Empfehlungen, Gutschein-Meldungen, Liefer- und Restock-Mails.

const de = {
  _ns: "wallet",

  // --- Kundenkonto: Guthaben ---
  balance: {
    navLabel: "Guthaben",
    metaTitle: "Guthaben",
    title: "Guthaben",
    intro: "Lade dein Guthaben auf und bezahle damit künftige Bestellungen.",
    current: "Aktuelles Guthaben",
    topUpTitle: "Guthaben aufladen",
    topUpIntro: "Betrag wählen und per Stripe sicher bezahlen – die Gutschrift erfolgt sofort nach der Zahlung.",
    amountLabel: "Betrag in Euro",
    amountPlaceholder: "z. B. 20",
    topUpCta: "Jetzt aufladen",
    minHint: "Mindestbetrag: {min}",
    redirecting: "Weiterleitung …",
    invalidAmount: "Bitte einen gültigen Betrag (mindestens {min}) eingeben.",
    error: "Aufladung fehlgeschlagen. Bitte später erneut versuchen.",
    historyTitle: "Buchungen",
    empty: "Noch keine Buchungen.",
    colDate: "Datum",
    colType: "Art",
    colNote: "Hinweis",
    colAmount: "Betrag",
    types: {
      TOPUP: "Aufladung",
      PURCHASE: "Kauf",
      REFERRAL: "Empfehlung",
      ADMIN: "Korrektur",
      REFUND: "Erstattung",
    },
  },

  // --- Kundenkonto: Empfehlungen ---
  referrals: {
    navLabel: "Empfehlungen",
    metaTitle: "Empfehlungen",
    title: "Freunde werben",
    intro: "Teile deinen Link. Kauft ein geworbener Freund zum ersten Mal, erhaltet ihr beide eine Gutschrift.",
    yourCode: "Dein Empfehlungscode",
    yourLink: "Dein Empfehlungslink",
    howTitle: "So funktioniert’s",
    howReward: "Du erhältst {amount} Guthaben pro geworbenem Erstkäufer.",
    howFriend: "Dein Freund erhält {amount} Startguthaben.",
    howRewardOnly: "Du erhältst {amount} Guthaben pro geworbenem Erstkäufer.",
    howGeneric: "Kauft ein geworbener Freund zum ersten Mal, werdet ihr beide belohnt.",
    statInvited: "Geworbene",
    statEarned: "Verdiente Prämien",
  },

  // --- Gutschein (Checkout / Shop-Integration) ---
  coupon: {
    label: "Gutscheincode",
    placeholder: "CODE",
    apply: "Einlösen",
    remove: "Entfernen",
    applied: "Gutschein {code} angewendet (−{amount}).",
    errors: {
      notFound: "Dieser Gutscheincode ist ungültig.",
      inactive: "Dieser Gutschein ist nicht mehr aktiv.",
      expired: "Dieser Gutschein ist abgelaufen.",
      exhausted: "Dieser Gutschein wurde bereits zu oft eingelöst.",
      minOrder: "Mindestbestellwert für diesen Gutschein: {min}.",
    },
  },

  // --- Checkout: Guthaben einsetzen ---
  checkout: {
    useBalance: "Guthaben einsetzen",
    balanceAvailable: "Verfügbar: {amount}",
    balanceApplied: "Guthaben eingesetzt: −{amount}",
    loginRequired: "Für den Kauf ist eine Anmeldung erforderlich.",
    paypalZeroTotal: "Der Betrag ist bereits durch dein Guthaben gedeckt – bitte den normalen Checkout nutzen.",
  },

  // --- Liefer-Mail (nach bezahltem Kauf) ---
  delivery: {
    subject: "Deine Bestellung bei w0nder.Market",
    heading: "Vielen Dank für deinen Kauf!",
    thanks: "Hier sind deine Zugangsdaten. Du findest sie jederzeit auch in deinem Kundenkonto.",
    keyPending: "Wird nachgeliefert",
    downloadLabel: "Datei herunterladen",
    total: "Gesamt: {total}",
    tip: "Bewahre diese E-Mail sicher auf.",
    questions: "Bei Fragen antworte einfach auf diese E-Mail.",
  },

  // --- Wieder-auf-Lager-Mail ---
  restock: {
    subject: "Wieder verfügbar: {name}",
    heading: "Wieder auf Lager!",
    intro: "Gute Nachrichten: {name} ist wieder verfügbar. Sei schnell, der Vorrat kann begrenzt sein.",
    cta: "Zum Shop",
  },
};

const en: typeof de = {
  _ns: "wallet",

  balance: {
    navLabel: "Balance",
    metaTitle: "Balance",
    title: "Balance",
    intro: "Top up your balance and use it to pay for future orders.",
    current: "Current balance",
    topUpTitle: "Top up balance",
    topUpIntro: "Choose an amount and pay securely via Stripe – the credit is added right after payment.",
    amountLabel: "Amount in euros",
    amountPlaceholder: "e.g. 20",
    topUpCta: "Top up now",
    minHint: "Minimum amount: {min}",
    redirecting: "Redirecting …",
    invalidAmount: "Please enter a valid amount (at least {min}).",
    error: "Top-up failed. Please try again later.",
    historyTitle: "Transactions",
    empty: "No transactions yet.",
    colDate: "Date",
    colType: "Type",
    colNote: "Note",
    colAmount: "Amount",
    types: {
      TOPUP: "Top-up",
      PURCHASE: "Purchase",
      REFERRAL: "Referral",
      ADMIN: "Adjustment",
      REFUND: "Refund",
    },
  },

  referrals: {
    navLabel: "Referrals",
    metaTitle: "Referrals",
    title: "Refer friends",
    intro: "Share your link. When a referred friend buys for the first time, you both get a credit.",
    yourCode: "Your referral code",
    yourLink: "Your referral link",
    howTitle: "How it works",
    howReward: "You get {amount} credit for every referred first-time buyer.",
    howFriend: "Your friend gets {amount} starting credit.",
    howRewardOnly: "You get {amount} credit for every referred first-time buyer.",
    howGeneric: "When a referred friend buys for the first time, you are both rewarded.",
    statInvited: "Referred",
    statEarned: "Rewards earned",
  },

  coupon: {
    label: "Coupon code",
    placeholder: "CODE",
    apply: "Apply",
    remove: "Remove",
    applied: "Coupon {code} applied (−{amount}).",
    errors: {
      notFound: "This coupon code is invalid.",
      inactive: "This coupon is no longer active.",
      expired: "This coupon has expired.",
      exhausted: "This coupon has already been used too many times.",
      minOrder: "Minimum order value for this coupon: {min}.",
    },
  },

  checkout: {
    useBalance: "Use balance",
    balanceAvailable: "Available: {amount}",
    balanceApplied: "Balance applied: −{amount}",
    loginRequired: "You need to sign in to complete the purchase.",
    paypalZeroTotal: "The amount is already covered by your balance – please use the regular checkout.",
  },

  delivery: {
    subject: "Your order at w0nder.Market",
    heading: "Thank you for your purchase!",
    thanks: "Here are your credentials. You can also find them anytime in your account.",
    keyPending: "Will be delivered shortly",
    downloadLabel: "Download file",
    total: "Total: {total}",
    tip: "Keep this email in a safe place.",
    questions: "If you have any questions, just reply to this email.",
  },

  restock: {
    subject: "Back in stock: {name}",
    heading: "Back in stock!",
    intro: "Good news: {name} is available again. Be quick, stock may be limited.",
    cta: "To the shop",
  },
};

const fr: typeof de = {
  _ns: "wallet",

  balance: {
    navLabel: "Solde",
    metaTitle: "Solde",
    title: "Solde",
    intro: "Rechargez votre solde et utilisez-le pour payer vos prochaines commandes.",
    current: "Solde actuel",
    topUpTitle: "Recharger le solde",
    topUpIntro: "Choisissez un montant et payez en toute sécurité via Stripe – le crédit est ajouté juste après le paiement.",
    amountLabel: "Montant en euros",
    amountPlaceholder: "p. ex. 20",
    topUpCta: "Recharger maintenant",
    minHint: "Montant minimum : {min}",
    redirecting: "Redirection …",
    invalidAmount: "Veuillez saisir un montant valide (au moins {min}).",
    error: "Échec de la recharge. Veuillez réessayer plus tard.",
    historyTitle: "Opérations",
    empty: "Aucune opération pour le moment.",
    colDate: "Date",
    colType: "Type",
    colNote: "Note",
    colAmount: "Montant",
    types: {
      TOPUP: "Recharge",
      PURCHASE: "Achat",
      REFERRAL: "Parrainage",
      ADMIN: "Ajustement",
      REFUND: "Remboursement",
    },
  },

  referrals: {
    navLabel: "Parrainage",
    metaTitle: "Parrainage",
    title: "Parrainez vos amis",
    intro: "Partagez votre lien. Lorsqu’un ami parrainé achète pour la première fois, vous recevez tous les deux un crédit.",
    yourCode: "Votre code de parrainage",
    yourLink: "Votre lien de parrainage",
    howTitle: "Comment ça marche",
    howReward: "Vous recevez {amount} de crédit pour chaque premier achat d’un filleul.",
    howFriend: "Votre ami reçoit {amount} de crédit de bienvenue.",
    howRewardOnly: "Vous recevez {amount} de crédit pour chaque premier achat d’un filleul.",
    howGeneric: "Lorsqu’un ami parrainé achète pour la première fois, vous êtes récompensés tous les deux.",
    statInvited: "Filleuls",
    statEarned: "Primes gagnées",
  },

  coupon: {
    label: "Code promo",
    placeholder: "CODE",
    apply: "Appliquer",
    remove: "Retirer",
    applied: "Code promo {code} appliqué (−{amount}).",
    errors: {
      notFound: "Ce code promo est invalide.",
      inactive: "Ce code promo n’est plus actif.",
      expired: "Ce code promo a expiré.",
      exhausted: "Ce code promo a déjà été utilisé trop de fois.",
      minOrder: "Montant minimum de commande pour ce code : {min}.",
    },
  },

  checkout: {
    useBalance: "Utiliser le solde",
    balanceAvailable: "Disponible : {amount}",
    balanceApplied: "Solde utilisé : −{amount}",
    loginRequired: "Vous devez vous connecter pour finaliser l’achat.",
    paypalZeroTotal: "Le montant est déjà couvert par votre solde – utilisez le paiement habituel.",
  },

  delivery: {
    subject: "Votre commande chez w0nder.Market",
    heading: "Merci pour votre achat !",
    thanks: "Voici vos identifiants. Vous les retrouverez à tout moment dans votre compte.",
    keyPending: "Sera livré prochainement",
    downloadLabel: "Télécharger le fichier",
    total: "Total : {total}",
    tip: "Conservez cet e-mail en lieu sûr.",
    questions: "Pour toute question, répondez simplement à cet e-mail.",
  },

  restock: {
    subject: "De nouveau disponible : {name}",
    heading: "De nouveau en stock !",
    intro: "Bonne nouvelle : {name} est de nouveau disponible. Dépêchez-vous, le stock peut être limité.",
    cta: "Vers la boutique",
  },
};

export default { de, en, fr };
