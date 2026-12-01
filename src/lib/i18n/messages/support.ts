// Namespace "support" – Deutsch ist die Quelle; en/fr müssen exakt dieselben Schlüssel haben
// (durch den Typ `typeof de` vom Compiler geprüft). Support-Tickets im Kundenkonto und
// der wiederverwendbare Ticket-Verlauf (auch für die Admin-Oberfläche).

const de = {
  _ns: "support",
  metaTitle: "Support",
  title: "Support",
  intro: "Stelle eine Frage oder melde ein Problem. Wir antworten so schnell wie möglich.",
  new: {
    title: "Neues Ticket",
    subject: "Betreff",
    order: "Bestellung",
    orderOptional: "optional",
    orderNone: "Keine Bestellung",
    message: "Nachricht",
    messagePlaceholder: "Beschreibe dein Anliegen so genau wie möglich.",
    submit: "Ticket erstellen",
    sending: "Senden …",
    errorMissing: "Bitte gib einen Betreff und eine Nachricht ein.",
  },
  list: {
    title: "Deine Tickets",
    empty: "Du hast noch keine Tickets.",
    messages: { one: "{count} Nachricht", other: "{count} Nachrichten" },
  },
  status: {
    OPEN: "Offen",
    ANSWERED: "Beantwortet",
    CLOSED: "Geschlossen",
  },
  thread: {
    back: "← Alle Tickets",
    orderRef: "Zur Bestellung {id}",
    staff: "Team",
    customer: "Kunde",
    closedNote: "Dieses Ticket ist geschlossen. Eröffne bei Bedarf ein neues Ticket.",
    replyLabel: "Antwort",
    replyPlaceholder: "Schreibe deine Antwort …",
    sending: "Senden …",
    send: "Antwort senden",
    close: "Ticket schließen",
  },
  messages: {
    bodyMissing: "Bitte gib eine Nachricht ein.",
    notFound: "Ticket nicht gefunden.",
    closed: "Dieses Ticket ist geschlossen.",
  },
};

const en: typeof de = {
  _ns: "support",
  metaTitle: "Support",
  title: "Support",
  intro: "Ask a question or report a problem. We'll reply as soon as we can.",
  new: {
    title: "New ticket",
    subject: "Subject",
    order: "Order",
    orderOptional: "optional",
    orderNone: "No order",
    message: "Message",
    messagePlaceholder: "Describe your request as precisely as possible.",
    submit: "Create ticket",
    sending: "Sending …",
    errorMissing: "Please enter a subject and a message.",
  },
  list: {
    title: "Your tickets",
    empty: "You don't have any tickets yet.",
    messages: { one: "{count} message", other: "{count} messages" },
  },
  status: {
    OPEN: "Open",
    ANSWERED: "Answered",
    CLOSED: "Closed",
  },
  thread: {
    back: "← All tickets",
    orderRef: "Regarding order {id}",
    staff: "Team",
    customer: "Customer",
    closedNote: "This ticket is closed. Open a new ticket if you need further help.",
    replyLabel: "Reply",
    replyPlaceholder: "Write your reply …",
    sending: "Sending …",
    send: "Send reply",
    close: "Close ticket",
  },
  messages: {
    bodyMissing: "Please enter a message.",
    notFound: "Ticket not found.",
    closed: "This ticket is closed.",
  },
};

const fr: typeof de = {
  _ns: "support",
  metaTitle: "Support",
  title: "Support",
  intro: "Posez une question ou signalez un problème. Nous répondons dès que possible.",
  new: {
    title: "Nouveau ticket",
    subject: "Objet",
    order: "Commande",
    orderOptional: "facultatif",
    orderNone: "Aucune commande",
    message: "Message",
    messagePlaceholder: "Décrivez votre demande aussi précisément que possible.",
    submit: "Créer le ticket",
    sending: "Envoi …",
    errorMissing: "Veuillez saisir un objet et un message.",
  },
  list: {
    title: "Vos tickets",
    empty: "Vous n'avez encore aucun ticket.",
    messages: { one: "{count} message", other: "{count} messages" },
  },
  status: {
    OPEN: "Ouvert",
    ANSWERED: "Répondu",
    CLOSED: "Fermé",
  },
  thread: {
    back: "← Tous les tickets",
    orderRef: "Concernant la commande {id}",
    staff: "Équipe",
    customer: "Client",
    closedNote: "Ce ticket est fermé. Ouvrez un nouveau ticket si besoin.",
    replyLabel: "Réponse",
    replyPlaceholder: "Rédigez votre réponse …",
    sending: "Envoi …",
    send: "Envoyer la réponse",
    close: "Fermer le ticket",
  },
  messages: {
    bodyMissing: "Veuillez saisir un message.",
    notFound: "Ticket introuvable.",
    closed: "Ce ticket est fermé.",
  },
};

export default { de, en, fr };
