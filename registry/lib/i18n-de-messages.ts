/**
 * Рядки кіта німецькою (простір імен `erp-ui`, ADR-0110): лист, шаблони й готові відповіді. Ті самі ключі, що в
 * `i18n-uk-email.ts`; входять у `lib/i18n-de`. Множина: `_one/_other`.
 */
import type { ErpUiTranslation } from "@/registry/lib/i18n-uk"
import type { ukEmail } from "@/registry/lib/i18n-uk-email"

export const deMessages = {
  emailComposer: {
    formLabel: "E-Mail",
    tabsLabel: "E-Mail oder Vorschau",
    write: "E-Mail",
    preview: "Vorschau",
    to: "An",
    cc: "Kopie",
    bcc: "Blindkopie",
    recipientsPlaceholder: "Name oder Adresse",
    addRecipient: "{{email}} hinzufügen",
    removeRecipient: "{{email}} entfernen",
    recipientsAdded: "Hinzugefügt: {{emails}}",
    recipientsRemoved: "Entfernt: {{emails}}",
    contacts: "Kontakte",
    subject: "Betreff",
    body: "Text der E-Mail",
    signature: "Signatur, wird am Ende der E-Mail angefügt",
    template: "Vorlage",
    reply: "Textbaustein",
    replaceTitle: "E-Mail durch die Vorlage ersetzen?",
    replaceDescription: "Der aktuelle Betreff und Text gehen verloren.",
    replace: "Ersetzen",
    replaced: "Vorlage „{{name}}“ eingesetzt",
    cancel: "Abbrechen",
    send: "Senden",
    sent: "Die E-Mail wird gesendet",
    errors: {
      address: "Prüfen Sie die Adresse: {{address}}",
      recipients: "Geben Sie mindestens eine Adresse an",
      tooMany: "Höchstens {{max}} Adressen pro E-Mail",
      subject: "Geben Sie einen Betreff an",
      subjectTooLong: "Höchstens {{max}} Zeichen",
      subjectInvalid: "Der Betreff muss einzeilig sein",
      body: "Schreiben Sie den Text der E-Mail",
      variables_one:
        "Füllen Sie {{count}} leere Stelle aus oder entfernen Sie sie",
      variables_other:
        "Füllen Sie {{count}} leere Stellen aus oder entfernen Sie sie",
    },
  },
  letterVariables: {
    insert: "Variable einfügen",
    search: "Variable suchen",
    notFound: "Diese Variable gibt es nicht",
    blank: "nicht ausgefüllt",
    missingTitle: "Leere Stellen in der E-Mail",
    missingDescription:
      "Tragen Sie einen Wert ein oder entfernen Sie den Platzhalter: Mit einer leeren Stelle wird die E-Mail nicht gesendet.",
    unknown: "Unbekannte Variable {{token}}",
    fill: "Einsetzen",
    fillFor: "Einsetzen: {{name}}",
    filled: "Eingesetzt: {{name}}",
  },
  emailPreview: {
    frame: "Vorschau der E-Mail „{{subject}}“",
    noSubject: "Ohne Betreff",
    width: "Breite der Vorschau",
    desktop: "Computer",
    phone: "Smartphone",
  },
  messageTemplates: {
    kindsLabel: "Art der Vorlagen",
    kinds: { email: "E-Mails", reply: "Textbausteine" },
    list: { email: "E-Mail-Vorlagen", reply: "Textbausteine" },
    create: { email: "Neue E-Mail-Vorlage", reply: "Neuer Textbaustein" },
    edit: { email: "E-Mail-Vorlage", reply: "Textbaustein" },
    empty: {
      email: "Noch keine E-Mail-Vorlagen",
      reply: "Noch keine Textbausteine",
    },
    emptyDescription: {
      email:
        "Legen Sie eine E-Mail an, die Sie oft senden: Sie lässt sich dann mit einem Klick einsetzen.",
      reply:
        "Legen Sie einen Satz an, den Sie oft schreiben: Er lässt sich dann in eine E-Mail einfügen.",
    },
    readOnly:
      "Sie sehen die Vorlagen, ändern können sie nur Personen mit der entsprechenden Berechtigung.",
    shown: "{{shown}} von {{total}} angezeigt",
    search: "Nach Namen suchen",
    notFound: "Nichts gefunden",
    loading: "Vorlagen werden geladen",
    failed: "Die Vorlagen konnten nicht geladen werden",
    retry: "Erneut versuchen",
    editFor: "„{{name}}“ bearbeiten",
    removeFor: "„{{name}}“ löschen",
    name: "Name",
    nameHint: "Nur Ihr Team sieht ihn.",
    resource: "Für welche Datensätze",
    anyResource: "Für alle",
    language: "Sprache der E-Mail",
    anyLanguage: "Sprache des Unternehmens",
    subject: "Betreff",
    body: "Text",
    bodyHint:
      "Variablen in Klammern werden durch Werte ersetzt, wenn die Vorlage eingesetzt wird.",
    preview: "Beispiel der E-Mail",
    save: "Speichern",
    saved: "Vorlage gespeichert",
    removeTitle: "„{{name}}“ löschen?",
    removeDescription:
      "Die Vorlage verschwindet für das ganze Team. Gesendete E-Mails bleiben erhalten.",
    remove: "Vorlage löschen",
    removed: "Vorlage gelöscht",
    errors: {
      name: "Geben Sie einen Namen an",
      nameTooLong: "Höchstens {{max}} Zeichen",
      body: "Schreiben Sie den Text",
      unknownVariable: "Für diese Datensätze gibt es keine Variable {{token}}",
    },
  },
} satisfies ErpUiTranslation<typeof ukEmail>
