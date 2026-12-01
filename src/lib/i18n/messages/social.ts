// Namespace "social" – Deutsch ist die Quelle; en/fr müssen exakt dieselben Schlüssel haben
// (durch den Typ `typeof de` vom Compiler geprüft).
// Inhalt: Discord-Login/-Verknüpfung, E-Mail-Bestätigung und Passwort-Reset.

const de = {
  _ns: "social",

  discord: {
    loginButton: "Mit Discord anmelden",
    orDivider: "oder",
    notEnabled: "Discord-Anmeldung ist derzeit nicht verfügbar.",
    failed: "Die Discord-Anmeldung ist fehlgeschlagen. Bitte versuche es erneut.",
    notLinked: "Es ist kein Discord-Konto verknüpft.",
    unlinkNeedsPassword:
      "Lege zuerst ein Passwort fest, bevor du Discord trennst – sonst kannst du dich nicht mehr anmelden.",
    unlinked: "Discord-Verknüpfung wurde aufgehoben.",
  },

  mail: {
    verify: {
      subject: "Bestätige deine E-Mail-Adresse",
      heading: "Willkommen bei w0nder.Market!",
      intro: "Bitte bestätige deine E-Mail-Adresse, um dein Konto vollständig zu aktivieren.",
      button: "E-Mail bestätigen",
      fallback: "Falls der Button nicht funktioniert, öffne diesen Link:",
      expiry: "Dieser Link ist 24 Stunden gültig.",
    },
    reset: {
      subject: "Passwort zurücksetzen",
      heading: "Passwort zurücksetzen",
      intro: "Du hast angefordert, dein Passwort zurückzusetzen. Klicke auf den Button, um ein neues zu wählen.",
      button: "Neues Passwort festlegen",
      fallback: "Falls der Button nicht funktioniert, öffne diesen Link:",
      expiry: "Dieser Link ist 1 Stunde gültig.",
      ignore: "Wenn du das nicht angefordert hast, kannst du diese E-Mail ignorieren.",
    },
  },

  forgot: {
    metaTitle: "Passwort vergessen",
    title: "Passwort vergessen",
    subtitle: "Gib deine E-Mail-Adresse ein. Wir senden dir einen Link zum Zurücksetzen.",
    emailLabel: "E-Mail",
    submit: "Link anfordern",
    pending: "Wird gesendet …",
    backToLogin: "Zurück zur Anmeldung",
    invalidEmail: "Bitte gib eine gültige E-Mail-Adresse ein.",
    success: "Falls ein Konto mit dieser Adresse existiert, haben wir dir einen Link gesendet.",
  },

  reset: {
    metaTitle: "Neues Passwort",
    title: "Neues Passwort festlegen",
    subtitle: "Wähle ein neues, sicheres Passwort für dein Konto.",
    newPassword: "Neues Passwort",
    minHint: "Mindestens {min} Zeichen.",
    confirm: "Passwort bestätigen",
    submit: "Passwort speichern",
    pending: "Speichern …",
    tooShort: "Das Passwort muss mindestens {min} Zeichen lang sein.",
    tooLong: "Das Passwort darf höchstens {max} Zeichen lang sein.",
    mismatch: "Die Passwörter stimmen nicht überein.",
    invalidToken: "Dieser Link ist ungültig oder abgelaufen. Bitte fordere einen neuen an.",
    success: "Dein Passwort wurde geändert. Du kannst dich jetzt anmelden.",
    missingToken: "Es fehlt ein gültiger Link. Bitte fordere das Zurücksetzen erneut an.",
    toLogin: "Zur Anmeldung",
    requestNew: "Neuen Link anfordern",
  },

  verify: {
    metaTitle: "E-Mail bestätigen",
    okTitle: "E-Mail bestätigt",
    okBody: "Danke! Deine E-Mail-Adresse wurde erfolgreich bestätigt.",
    invalidTitle: "Link ungültig",
    invalidBody: "Dieser Bestätigungslink ist ungültig oder abgelaufen. Fordere in den Einstellungen einen neuen an.",
    alreadyTitle: "Bereits bestätigt",
    alreadyBody: "Deine E-Mail-Adresse war bereits bestätigt.",
    toAccount: "Zum Konto",
    toLogin: "Zur Anmeldung",
  },

  banner: {
    text: "Bitte bestätige deine E-Mail-Adresse.",
    action: "E-Mail erneut senden",
  },

  account: {
    discordTitle: "Discord",
    discordLinkedAs: "Verknüpft als {name}.",
    discordNotLinked: "Kein Discord-Konto verknüpft.",
    discordLinkButton: "Discord verknüpfen",
    discordUnlinkButton: "Discord trennen",
    verifyTitle: "E-Mail-Bestätigung",
    verified: "Deine E-Mail-Adresse ist bestätigt.",
    notVerified: "Deine E-Mail-Adresse ist noch nicht bestätigt.",
    resendButton: "Bestätigungs-Mail senden",
    resendPending: "Wird gesendet …",
    alreadyVerified: "Deine E-Mail-Adresse ist bereits bestätigt.",
    verifySent: "Wir haben dir eine Bestätigungs-Mail gesendet.",
  },

  setPassword: {
    title: "Passwort festlegen",
    intro: "Lege ein Passwort fest, um dich künftig auch mit E-Mail und Passwort anzumelden.",
    newPassword: "Passwort",
    minHint: "Mindestens {min} Zeichen.",
    confirm: "Passwort bestätigen",
    submit: "Passwort festlegen",
    pending: "Speichern …",
    alreadySet: "Für dieses Konto ist bereits ein Passwort gesetzt.",
    tooShort: "Das Passwort muss mindestens {min} Zeichen lang sein.",
    tooLong: "Das Passwort darf höchstens {max} Zeichen lang sein.",
    mismatch: "Die Passwörter stimmen nicht überein.",
    success: "Passwort festgelegt. Du kannst dich jetzt auch mit E-Mail und Passwort anmelden.",
  },
};

const en: typeof de = {
  _ns: "social",

  discord: {
    loginButton: "Sign in with Discord",
    orDivider: "or",
    notEnabled: "Discord sign-in is currently unavailable.",
    failed: "Discord sign-in failed. Please try again.",
    notLinked: "No Discord account is linked.",
    unlinkNeedsPassword:
      "Set a password first before unlinking Discord – otherwise you won't be able to sign in.",
    unlinked: "Discord has been unlinked.",
  },

  mail: {
    verify: {
      subject: "Confirm your email address",
      heading: "Welcome to w0nder.Market!",
      intro: "Please confirm your email address to fully activate your account.",
      button: "Confirm email",
      fallback: "If the button doesn't work, open this link:",
      expiry: "This link is valid for 24 hours.",
    },
    reset: {
      subject: "Reset your password",
      heading: "Reset your password",
      intro: "You requested to reset your password. Click the button to choose a new one.",
      button: "Set a new password",
      fallback: "If the button doesn't work, open this link:",
      expiry: "This link is valid for 1 hour.",
      ignore: "If you didn't request this, you can safely ignore this email.",
    },
  },

  forgot: {
    metaTitle: "Forgot password",
    title: "Forgot password",
    subtitle: "Enter your email address and we'll send you a reset link.",
    emailLabel: "Email",
    submit: "Request link",
    pending: "Sending …",
    backToLogin: "Back to sign in",
    invalidEmail: "Please enter a valid email address.",
    success: "If an account with this address exists, we've sent you a link.",
  },

  reset: {
    metaTitle: "New password",
    title: "Set a new password",
    subtitle: "Choose a new, secure password for your account.",
    newPassword: "New password",
    minHint: "At least {min} characters.",
    confirm: "Confirm password",
    submit: "Save password",
    pending: "Saving …",
    tooShort: "Your password must be at least {min} characters long.",
    tooLong: "Your password can be at most {max} characters long.",
    mismatch: "The passwords don't match.",
    invalidToken: "This link is invalid or has expired. Please request a new one.",
    success: "Your password has been changed. You can now sign in.",
    missingToken: "A valid link is missing. Please request a password reset again.",
    toLogin: "Go to sign in",
    requestNew: "Request a new link",
  },

  verify: {
    metaTitle: "Confirm email",
    okTitle: "Email confirmed",
    okBody: "Thank you! Your email address has been confirmed successfully.",
    invalidTitle: "Invalid link",
    invalidBody: "This confirmation link is invalid or has expired. Request a new one in your settings.",
    alreadyTitle: "Already confirmed",
    alreadyBody: "Your email address was already confirmed.",
    toAccount: "Go to account",
    toLogin: "Go to sign in",
  },

  banner: {
    text: "Please confirm your email address.",
    action: "Resend email",
  },

  account: {
    discordTitle: "Discord",
    discordLinkedAs: "Linked as {name}.",
    discordNotLinked: "No Discord account linked.",
    discordLinkButton: "Link Discord",
    discordUnlinkButton: "Unlink Discord",
    verifyTitle: "Email confirmation",
    verified: "Your email address is confirmed.",
    notVerified: "Your email address isn't confirmed yet.",
    resendButton: "Send confirmation email",
    resendPending: "Sending …",
    alreadyVerified: "Your email address is already confirmed.",
    verifySent: "We've sent you a confirmation email.",
  },

  setPassword: {
    title: "Set a password",
    intro: "Set a password so you can also sign in with email and password from now on.",
    newPassword: "Password",
    minHint: "At least {min} characters.",
    confirm: "Confirm password",
    submit: "Set password",
    pending: "Saving …",
    alreadySet: "A password is already set for this account.",
    tooShort: "Your password must be at least {min} characters long.",
    tooLong: "Your password can be at most {max} characters long.",
    mismatch: "The passwords don't match.",
    success: "Password set. You can now also sign in with email and password.",
  },
};

const fr: typeof de = {
  _ns: "social",

  discord: {
    loginButton: "Se connecter avec Discord",
    orDivider: "ou",
    notEnabled: "La connexion via Discord est actuellement indisponible.",
    failed: "La connexion via Discord a échoué. Veuillez réessayer.",
    notLinked: "Aucun compte Discord n'est associé.",
    unlinkNeedsPassword:
      "Définissez d'abord un mot de passe avant de dissocier Discord, sinon vous ne pourrez plus vous connecter.",
    unlinked: "Discord a été dissocié.",
  },

  mail: {
    verify: {
      subject: "Confirmez votre adresse e-mail",
      heading: "Bienvenue sur w0nder.Market !",
      intro: "Veuillez confirmer votre adresse e-mail pour activer entièrement votre compte.",
      button: "Confirmer l'e-mail",
      fallback: "Si le bouton ne fonctionne pas, ouvrez ce lien :",
      expiry: "Ce lien est valable 24 heures.",
    },
    reset: {
      subject: "Réinitialiser votre mot de passe",
      heading: "Réinitialiser votre mot de passe",
      intro: "Vous avez demandé à réinitialiser votre mot de passe. Cliquez sur le bouton pour en choisir un nouveau.",
      button: "Définir un nouveau mot de passe",
      fallback: "Si le bouton ne fonctionne pas, ouvrez ce lien :",
      expiry: "Ce lien est valable 1 heure.",
      ignore: "Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail.",
    },
  },

  forgot: {
    metaTitle: "Mot de passe oublié",
    title: "Mot de passe oublié",
    subtitle: "Saisissez votre adresse e-mail et nous vous enverrons un lien de réinitialisation.",
    emailLabel: "E-mail",
    submit: "Demander le lien",
    pending: "Envoi …",
    backToLogin: "Retour à la connexion",
    invalidEmail: "Veuillez saisir une adresse e-mail valide.",
    success: "Si un compte existe avec cette adresse, nous vous avons envoyé un lien.",
  },

  reset: {
    metaTitle: "Nouveau mot de passe",
    title: "Définir un nouveau mot de passe",
    subtitle: "Choisissez un nouveau mot de passe sécurisé pour votre compte.",
    newPassword: "Nouveau mot de passe",
    minHint: "Au moins {min} caractères.",
    confirm: "Confirmer le mot de passe",
    submit: "Enregistrer le mot de passe",
    pending: "Enregistrement …",
    tooShort: "Le mot de passe doit contenir au moins {min} caractères.",
    tooLong: "Le mot de passe ne peut pas dépasser {max} caractères.",
    mismatch: "Les mots de passe ne correspondent pas.",
    invalidToken: "Ce lien est invalide ou a expiré. Veuillez en demander un nouveau.",
    success: "Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.",
    missingToken: "Un lien valide est manquant. Veuillez redemander la réinitialisation.",
    toLogin: "Aller à la connexion",
    requestNew: "Demander un nouveau lien",
  },

  verify: {
    metaTitle: "Confirmer l'e-mail",
    okTitle: "E-mail confirmé",
    okBody: "Merci ! Votre adresse e-mail a été confirmée avec succès.",
    invalidTitle: "Lien invalide",
    invalidBody: "Ce lien de confirmation est invalide ou a expiré. Demandez-en un nouveau dans vos paramètres.",
    alreadyTitle: "Déjà confirmé",
    alreadyBody: "Votre adresse e-mail était déjà confirmée.",
    toAccount: "Aller au compte",
    toLogin: "Aller à la connexion",
  },

  banner: {
    text: "Veuillez confirmer votre adresse e-mail.",
    action: "Renvoyer l'e-mail",
  },

  account: {
    discordTitle: "Discord",
    discordLinkedAs: "Associé en tant que {name}.",
    discordNotLinked: "Aucun compte Discord associé.",
    discordLinkButton: "Associer Discord",
    discordUnlinkButton: "Dissocier Discord",
    verifyTitle: "Confirmation de l'e-mail",
    verified: "Votre adresse e-mail est confirmée.",
    notVerified: "Votre adresse e-mail n'est pas encore confirmée.",
    resendButton: "Envoyer l'e-mail de confirmation",
    resendPending: "Envoi …",
    alreadyVerified: "Votre adresse e-mail est déjà confirmée.",
    verifySent: "Nous vous avons envoyé un e-mail de confirmation.",
  },

  setPassword: {
    title: "Définir un mot de passe",
    intro: "Définissez un mot de passe pour pouvoir aussi vous connecter avec e-mail et mot de passe.",
    newPassword: "Mot de passe",
    minHint: "Au moins {min} caractères.",
    confirm: "Confirmer le mot de passe",
    submit: "Définir le mot de passe",
    pending: "Enregistrement …",
    alreadySet: "Un mot de passe est déjà défini pour ce compte.",
    tooShort: "Le mot de passe doit contenir au moins {min} caractères.",
    tooLong: "Le mot de passe ne peut pas dépasser {max} caractères.",
    mismatch: "Les mots de passe ne correspondent pas.",
    success: "Mot de passe défini. Vous pouvez maintenant aussi vous connecter avec e-mail et mot de passe.",
  },
};

export default { de, en, fr };
