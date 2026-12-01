// Shop: Kopfzeile, Startseite, Katalog, Produktdetail, Warenkorb, Erfolgsseite,
// Checkout-Fehlermeldungen und Liefer-E-Mail.

const de = {
  header: {
    nav: "Hauptnavigation",
    cart: "Warenkorb",
    openCart: "Warenkorb öffnen",
    toShop: "Zum Shop",
    login: "Login",
    register: "Registrieren",
    account: "Mein Konto",
  },
  hero: {
    logoAlt: "w0nder.Market Logo",
    tagline:
      "Premium-Accounts und Mod-Menüs – geprüft, sofort verfügbar, mit automatischer Lieferung direkt nach der Zahlung.",
    cta: "Katalog ansehen →",
    support: "Support",
  },
  catalog: {
    canceled: "Zahlung abgebrochen – dein Warenkorb ist noch da. Du kannst jederzeit erneut zur Kasse gehen.",
    title: "Katalog",
    offers: { one: "{count} Angebot", other: "{count} Angebote" },
    filterLabel: "Nach Kategorie filtern",
    all: "Alle",
    empty: "Aktuell sind keine Angebote verfügbar.",
  },
  stock: {
    soldOut: "Ausverkauft",
    low: "nur {count} übrig",
    available: "verfügbar",
  },
  price: {
    from: "ab {price}",
  },
  card: {
    chooseDuration: "Laufzeit wählen",
    addToCart: "In den Warenkorb",
    maxInCart: "Maximale Menge im Warenkorb",
  },
  detail: {
    aria: "Produktdetails",
    title: "Details",
    close: "Schließen",
    duration: "Laufzeit",
    included: "Enthalten:",
    addWithDuration: "In den Warenkorb · {duration}",
  },
  cart: {
    aria: "Warenkorb",
    title: "Warenkorb",
    adjusted:
      "Dein Warenkorb wurde angepasst, weil einige Artikel nicht mehr (in dieser Menge oder Laufzeit) verfügbar sind.",
    empty: "Dein Warenkorb ist leer.",
    emptyHint: "Füge oben ein Angebot hinzu.",
    perUnit: "{price} pro Stück",
    decrease: "Menge verringern",
    increase: "Menge erhöhen",
    remove: "entfernen",
    redirecting: "Weiterleitung …",
    checkout: "Zur Kasse (Stripe)",
    checkoutFailed: "Checkout fehlgeschlagen.",
  },
  footer: {
    copyright: "© {year} w0nder.eu",
  },
  success: {
    title: "Vielen Dank für deinen Kauf!",
    sentTo: "Deine Lieferung wurde zusätzlich an {email} gesendet.",
    ready: "Deine Lieferung steht unten bereit – bitte sicher abspeichern.",
    keyPending: "Wird nachgeliefert – bitte kontaktiere den Support.",
    soldOutMeanwhile: {
      one: "Ein Artikel war in der Zwischenzeit ausverkauft.",
      other: "{count} Artikel waren in der Zwischenzeit ausverkauft.",
    },
    restock: "Wir liefern so schnell wie möglich nach – bitte melde dich beim Support.",
    toOrders: "Zu deinen Bestellungen →",
    assigned: "Diese Bestellung wurde deinem Konto zugeordnet. <link>Einloggen</link>, um sie jederzeit wiederzufinden.",
    guest:
      "Du hast als Gast bestellt – speichere deine Keys jetzt sicher ab. Tipp: <link>Registriere dich</link> (am besten mit derselben E-Mail-Adresse) und kaufe künftig eingeloggt ein – dann findest du Bestellungen und Keys jederzeit in deinem Konto. Gastbestellungen werden aus Sicherheitsgründen nicht nachträglich verknüpft.",
    guestWithEmail:
      "Du hast als Gast bestellt – speichere deine Keys jetzt sicher ab. Tipp: <link>Registriere dich</link> (am besten mit derselben E-Mail-Adresse, {email}) und kaufe künftig eingeloggt ein – dann findest du Bestellungen und Keys jederzeit in deinem Konto. Gastbestellungen werden aus Sicherheitsgründen nicht nachträglich verknüpft.",
    pendingTitle: "Zahlung wird verarbeitet …",
    pendingText:
      "Sobald die Zahlung bestätigt ist, wird deine Bestellung automatisch ausgeliefert. Lade diese Seite in Kürze neu.",
    errorTitle: "Bestellung nicht gefunden",
    errorText:
      "Wir konnten diese Bestellung nicht laden. Bitte kontaktiere den Support, falls dir Geld abgebucht wurde.",
    metaTitle: "Bestellung",
  },
  checkout: {
    notConfigured: "Stripe ist nicht konfiguriert (STRIPE_SECRET_KEY fehlt).",
    invalidRequest: "Ungültige Anfrage.",
    invalidCart: "Ungültiger Warenkorb.",
    emptyCart: "Warenkorb ist leer oder veraltet. Bitte lege die Artikel erneut in den Warenkorb.",
    unavailable: "Ein Artikel in deinem Warenkorb ist nicht mehr erhältlich. Bitte entferne ihn und versuche es erneut.",
    unavailableNamed: "„{name}“ ist nicht mehr erhältlich. Bitte entferne den Artikel und versuche es erneut.",
    maxPerOrder: "„{name}“: maximal {max} Stück pro Bestellung.",
    soldOut: "„{name}“ ist leider ausverkauft. Bitte entferne den Artikel aus dem Warenkorb.",
    notEnough: {
      one: "„{name}“: nur noch {count} Stück verfügbar, du hast {qty} im Warenkorb. Bitte reduziere die Menge.",
      other: "„{name}“: nur noch {count} Stück verfügbar, du hast {qty} im Warenkorb. Bitte reduziere die Menge.",
    },
    failed: "Checkout konnte nicht erstellt werden. Bitte versuche es später erneut.",
  },
  mail: {
    subject: "Deine Bestellung bei w0nder.Market",
    thanks: "Danke für deinen Kauf!",
    keyPending: "wird nachgeliefert – bitte Support kontaktieren",
    total: "Gesamt: {total}",
    tip: "Tipp: Wenn du beim Kauf eingeloggt bist, findest du Bestellungen und Keys jederzeit unter /account/orders.",
    questions: "Bei Fragen: Support kontaktieren.",
  },
};

const en: typeof de = {
  header: {
    nav: "Main navigation",
    cart: "Cart",
    openCart: "Open cart",
    toShop: "Go to the shop",
    login: "Log in",
    register: "Sign up",
    account: "My account",
  },
  hero: {
    logoAlt: "w0nder.Market logo",
    tagline:
      "Premium accounts and mod menus – verified, ready to go, and delivered automatically the moment your payment clears.",
    cta: "Browse the catalog →",
    support: "Support",
  },
  catalog: {
    canceled: "Payment cancelled – your cart is still here, so you can check out again whenever you like.",
    title: "Catalog",
    offers: { one: "{count} item", other: "{count} items" },
    filterLabel: "Filter by category",
    all: "All",
    empty: "No items are available right now.",
  },
  stock: {
    soldOut: "Sold out",
    low: "only {count} left",
    available: "in stock",
  },
  price: {
    from: "from {price}",
  },
  card: {
    chooseDuration: "Choose duration",
    addToCart: "Add to cart",
    maxInCart: "Maximum quantity in cart",
  },
  detail: {
    aria: "Product details",
    title: "Details",
    close: "Close",
    duration: "Duration",
    included: "What's included:",
    addWithDuration: "Add to cart · {duration}",
  },
  cart: {
    aria: "Cart",
    title: "Cart",
    adjusted:
      "We've updated your cart because some items are no longer available (in that quantity or duration).",
    empty: "Your cart is empty.",
    emptyHint: "Pick something from the catalog above.",
    perUnit: "{price} each",
    decrease: "Decrease quantity",
    increase: "Increase quantity",
    remove: "remove",
    redirecting: "Redirecting …",
    checkout: "Checkout (Stripe)",
    checkoutFailed: "Checkout failed.",
  },
  footer: {
    copyright: "© {year} w0nder.eu",
  },
  success: {
    title: "Thanks for your purchase!",
    sentTo: "We've also sent your order to {email}.",
    ready: "Your order is ready below – please save it somewhere safe.",
    keyPending: "Coming soon – please contact support.",
    soldOutMeanwhile: {
      one: "One item sold out while you were checking out.",
      other: "{count} items sold out while you were checking out.",
    },
    restock: "We'll deliver as soon as possible – please get in touch with support.",
    toOrders: "Go to your orders →",
    assigned: "This order has been linked to your account. <link>Log in</link> to find it any time.",
    guest:
      "You checked out as a guest – please save your keys somewhere safe now. Tip: <link>create an account</link> (ideally with the same email address) and stay logged in when you shop – you'll then find all your orders and keys in your account. For security reasons, guest orders can't be linked to an account afterwards.",
    guestWithEmail:
      "You checked out as a guest – please save your keys somewhere safe now. Tip: <link>create an account</link> (ideally with the same email address, {email}) and stay logged in when you shop – you'll then find all your orders and keys in your account. For security reasons, guest orders can't be linked to an account afterwards.",
    pendingTitle: "Processing your payment …",
    pendingText:
      "As soon as your payment is confirmed, your order will be delivered automatically. Please reload this page in a moment.",
    errorTitle: "Order not found",
    errorText: "We couldn't load this order. If you've been charged, please contact support.",
    metaTitle: "Order",
  },
  checkout: {
    notConfigured: "Stripe is not configured (STRIPE_SECRET_KEY is missing).",
    invalidRequest: "Invalid request.",
    invalidCart: "Invalid cart.",
    emptyCart: "Your cart is empty or out of date. Please add the items to your cart again.",
    unavailable: "An item in your cart is no longer available. Please remove it and try again.",
    unavailableNamed: "“{name}” is no longer available. Please remove it and try again.",
    maxPerOrder: "“{name}”: you can order up to {max} per purchase.",
    soldOut: "Sorry, “{name}” is sold out. Please remove it from your cart.",
    notEnough: {
      one: "“{name}”: only {count} left, but you have {qty} in your cart. Please reduce the quantity.",
      other: "“{name}”: only {count} left, but you have {qty} in your cart. Please reduce the quantity.",
    },
    failed: "We couldn't start the checkout. Please try again later.",
  },
  mail: {
    subject: "Your w0nder.Market order",
    thanks: "Thanks for your purchase!",
    keyPending: "coming soon – please contact support",
    total: "Total: {total}",
    tip: "Tip: if you were logged in when you bought, you'll always find your orders and keys under /account/orders.",
    questions: "Questions? Just contact support.",
  },
};

const fr: typeof de = {
  header: {
    nav: "Navigation principale",
    cart: "Panier",
    openCart: "Ouvrir le panier",
    toShop: "Aller à la boutique",
    login: "Connexion",
    register: "S'inscrire",
    account: "Mon compte",
  },
  hero: {
    logoAlt: "Logo w0nder.Market",
    tagline:
      "Comptes premium et mod menus – vérifiés, disponibles immédiatement et livrés automatiquement dès votre paiement validé.",
    cta: "Voir le catalogue →",
    support: "Support",
  },
  catalog: {
    canceled: "Paiement annulé – votre panier est toujours là. Vous pouvez repasser commande à tout moment.",
    title: "Catalogue",
    offers: { one: "{count} offre", other: "{count} offres" },
    filterLabel: "Filtrer par catégorie",
    all: "Toutes",
    empty: "Aucune offre n'est disponible pour le moment.",
  },
  stock: {
    soldOut: "Épuisé",
    low: "plus que {count}",
    available: "disponible",
  },
  price: {
    from: "à partir de {price}",
  },
  card: {
    chooseDuration: "Choisir la durée",
    addToCart: "Ajouter au panier",
    maxInCart: "Quantité maximale atteinte",
  },
  detail: {
    aria: "Détails du produit",
    title: "Détails",
    close: "Fermer",
    duration: "Durée",
    included: "Inclus :",
    addWithDuration: "Ajouter au panier · {duration}",
  },
  cart: {
    aria: "Panier",
    title: "Panier",
    adjusted:
      "Votre panier a été mis à jour, car certains articles ne sont plus disponibles (dans cette quantité ou cette durée).",
    empty: "Votre panier est vide.",
    emptyHint: "Ajoutez une offre depuis le catalogue ci-dessus.",
    perUnit: "{price} l'unité",
    decrease: "Diminuer la quantité",
    increase: "Augmenter la quantité",
    remove: "retirer",
    redirecting: "Redirection …",
    checkout: "Payer (Stripe)",
    checkoutFailed: "Le paiement a échoué.",
  },
  footer: {
    copyright: "© {year} w0nder.eu",
  },
  success: {
    title: "Merci pour votre achat !",
    sentTo: "Votre commande a également été envoyée à {email}.",
    ready: "Votre commande vous attend ci-dessous – pensez à la sauvegarder en lieu sûr.",
    keyPending: "Livraison à venir – merci de contacter le support.",
    soldOutMeanwhile: {
      one: "{count} article a été épuisé entre-temps.",
      other: "{count} articles ont été épuisés entre-temps.",
    },
    restock: "Nous livrerons dès que possible – merci de contacter le support.",
    toOrders: "Voir mes commandes →",
    assigned:
      "Cette commande a été associée à votre compte. <link>Connectez-vous</link> pour la retrouver à tout moment.",
    guest:
      "Vous avez commandé en tant qu'invité – sauvegardez vos clés en lieu sûr dès maintenant. Astuce : <link>créez un compte</link> (idéalement avec la même adresse e-mail) et restez connecté lors de vos prochains achats – vous retrouverez ainsi vos commandes et vos clés dans votre compte. Pour des raisons de sécurité, les commandes passées en invité ne peuvent pas être rattachées après coup.",
    guestWithEmail:
      "Vous avez commandé en tant qu'invité – sauvegardez vos clés en lieu sûr dès maintenant. Astuce : <link>créez un compte</link> (idéalement avec la même adresse e-mail, {email}) et restez connecté lors de vos prochains achats – vous retrouverez ainsi vos commandes et vos clés dans votre compte. Pour des raisons de sécurité, les commandes passées en invité ne peuvent pas être rattachées après coup.",
    pendingTitle: "Paiement en cours de traitement …",
    pendingText:
      "Dès que le paiement sera confirmé, votre commande sera livrée automatiquement. Rechargez cette page dans quelques instants.",
    errorTitle: "Commande introuvable",
    errorText:
      "Nous n'avons pas pu charger cette commande. Si vous avez été débité, merci de contacter le support.",
    metaTitle: "Commande",
  },
  checkout: {
    notConfigured: "Stripe n'est pas configuré (STRIPE_SECRET_KEY manquante).",
    invalidRequest: "Requête invalide.",
    invalidCart: "Panier invalide.",
    emptyCart: "Votre panier est vide ou obsolète. Merci d'y ajouter à nouveau les articles.",
    unavailable: "Un article de votre panier n'est plus disponible. Retirez-le, puis réessayez.",
    unavailableNamed: "« {name} » n'est plus disponible. Retirez-le, puis réessayez.",
    maxPerOrder: "« {name} » : {max} exemplaires maximum par commande.",
    soldOut: "« {name} » est malheureusement épuisé. Merci de le retirer de votre panier.",
    notEnough: {
      one: "« {name} » : plus que {count} exemplaire disponible, mais vous en avez {qty} dans votre panier. Merci de réduire la quantité.",
      other:
        "« {name} » : plus que {count} exemplaires disponibles, mais vous en avez {qty} dans votre panier. Merci de réduire la quantité.",
    },
    failed: "Impossible de lancer le paiement. Merci de réessayer plus tard.",
  },
  mail: {
    subject: "Votre commande sur w0nder.Market",
    thanks: "Merci pour votre achat !",
    keyPending: "livraison à venir – merci de contacter le support",
    total: "Total : {total}",
    tip: "Astuce : si vous étiez connecté lors de l'achat, vous retrouverez vos commandes et vos clés à tout moment sous /account/orders.",
    questions: "Une question ? Contactez le support.",
  },
};

const shop = { de, en, fr };
export default shop;
