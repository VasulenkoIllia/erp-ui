/**
 * Рядки кіта німецькою (простір імен `erp-ui`, ADR-0110): життєвий цикл документа, рядки документа, документ
 * із шаблону, нумерація, друк, реквізити сторін і закриті періоди. Ті самі ключі, що в `i18n-uk-documents.ts`,
 * `i18n-uk-document-lines.ts`, `i18n-uk-document-generator.ts`, `i18n-uk-numbering.ts`, `i18n-uk-print.ts`,
 * `i18n-uk-party.ts` і `i18n-uk-period-lock.ts`; входять у `lib/i18n-de`. Множина: `_one/_other`.
 */
import type { ErpUiTranslation } from "@/registry/lib/i18n-uk"
import type { ukDocumentGenerator } from "@/registry/lib/i18n-uk-document-generator"
import type { ukDocumentLines } from "@/registry/lib/i18n-uk-document-lines"
import type { ukDocuments } from "@/registry/lib/i18n-uk-documents"
import type { ukNumbering } from "@/registry/lib/i18n-uk-numbering"
import type { ukParty } from "@/registry/lib/i18n-uk-party"
import type { ukPeriodLock } from "@/registry/lib/i18n-uk-period-lock"
import type { ukPrint } from "@/registry/lib/i18n-uk-print"

export const deDocuments = {
  documentStates: {
    draft: "Entwurf",
    submitted: "Gebucht",
    cancelled: "Storniert",
  },
  documentActions: {
    label: "Dokumentaktionen",
    submit: "Buchen",
    cancel: "Stornieren",
    amend: "Korrigieren",
    reverse: "Gegenbuchen",
    none: "In diesem Status sind keine Aktionen verfügbar",
    noPermission: "Keine Berechtigung für diese Aktion",
    refused: "„{{action}}“ wurde nicht ausgeführt. {{reason}}",
    failed: "„{{action}}“ wurde nicht ausgeführt. {{message}}",
    done: {
      submit: "Dokument gebucht",
      cancel: "Dokument storniert",
      amend: "Korrigierte Kopie erstellt",
      reverse: "Gegenbuchung erstellt",
      other: "Ausgeführt: „{{action}}“",
    },
    confirm: {
      submit: {
        title: "Dokument buchen?",
        action: "Dokument buchen",
        description:
          "Ein gebuchtes Dokument lässt sich nicht mehr ändern. Fehler werden danach durch Stornieren oder eine Gegenbuchung korrigiert.",
      },
      cancel: {
        title: "Dokument stornieren?",
        action: "Dokument stornieren",
        description:
          "Das Dokument wird ungültig, bleibt aber in der Liste. Danach können Sie eine korrigierte Kopie erstellen.",
      },
      reverse: {
        title: "Dokument gegenbuchen?",
        action: "Dokument gegenbuchen",
        description:
          "Das Dokument bleibt gebucht, und daneben entsteht eine Gegenbuchung, die es ausgleicht.",
      },
      other: {
        title: "{{action}}?",
        action: "{{action}}",
        description: "Der Status des Dokuments ändert sich.",
      },
    },
    reason: "Grund",
    reasonOptional: "Grund (optional)",
    reasonRequired: "Geben Sie einen Grund an",
    keep: "Nicht ausführen",
    conflict: {
      title: "Ein anderer Benutzer hat das Dokument geändert",
      description:
        "Während Sie das Dokument angesehen haben, hat jemand es geändert. Vergleichen Sie die Werte, bevor Sie fortfahren.",
      mine: "Ihr Stand",
      theirs: "Aktuell",
      version: "Version",
      reload: "Aktuelle Version anzeigen",
    },
  },
  documentFlow: {
    label: "Dokumentenfluss",
    current: "Dieses Dokument",
    forbidden: "Kein Zugriff",
    deleted: "Gelöscht",
    links: {
      basedOn: "Auf Grundlage von {{number}}",
      amendedFrom: "Korrigierte Kopie von {{number}}",
      reversalOf: "Gegenbuchung zu {{number}}",
    },
    empty:
      "Noch keine verknüpften Dokumente. Dokumente, die aus diesem erstellt werden, erscheinen hier.",
    loading: "Verknüpfte Dokumente werden geladen",
    updating: "Verknüpfte Dokumente werden aktualisiert",
    error: "Verknüpfte Dokumente konnten nicht geladen werden.",
    offline:
      "Keine Verbindung, daher wurden die verknüpften Dokumente nicht geladen.",
    denied: "Keine Berechtigung, verknüpfte Dokumente zu sehen.",
    refresh:
      "Verknüpfte Dokumente konnten nicht aktualisiert werden. Die vorherigen werden angezeigt.",
    truncated:
      "Nicht alle verknüpften Dokumente werden angezeigt. Die übrigen finden Sie in den Dokumentlisten.",
  },
  documentLines: {
    label: "Dokumentpositionen",
    row: "Position {{index}}",
    add: "Position hinzufügen",
    addSection: "Abschnitt hinzufügen",
    addNote: "Notiz hinzufügen",
    insert: "Position darunter einfügen",
    insertSection: "Abschnitt darunter einfügen",
    insertNote: "Notiz darunter einfügen",
    empty: "Noch keine Positionen. Fügen Sie die erste hinzu.",
    section: "Abschnitt",
    sectionPlaceholder: "Name des Abschnitts",
    sectionSum: "Summe des Abschnitts",
    note: "Notiz",
    notePlaceholder: "Text der Notiz",
    item: "Artikel oder Leistung",
    itemPlaceholder: "Aus dem Verzeichnis wählen",
    name: "Bezeichnung",
    quantity: "Menge",
    unit: "Einheit",
    noUnit: "Ohne Einheit",
    price: "Preis",
    discount: "Rabatt",
    discountKind: "Rabattart: {{row}}",
    documentDiscountKind: "Rabattart für das Dokument",
    percent: "in Prozent",
    amount: "als Betrag",
    tax: "Steuer",
    noTax: "Ohne Steuer",
    sum: "Betrag",
    noSum: "noch nicht berechnet",
    toTotals: "Zu den Summen",
    moveSectionUp: "Abschnitt samt Positionen nach oben verschieben",
    moveSectionDown: "Abschnitt samt Positionen nach unten verschieben",
    search: {
      label: "In Positionen suchen",
      placeholder: "Text oder Positionsnummer",
      empty: "Nichts gefunden",
      found_one: "{{count}} Position gefunden",
      found_other: "{{count}} Positionen gefunden",
      more: "{{shown}} von {{total}} angezeigt. Verfeinern Sie die Suche.",
      noText: "ohne Bezeichnung",
    },
    totals: {
      label: "Summen",
      amount: "Summe vor Rabatten",
      lineDiscount: "Rabatt in Positionen",
      documentDiscount: "Rabatt auf das Dokument",
      net: "Netto",
      taxIncluded: "Inkl. {{name}}",
      total: "Gesamt",
      skipped_one:
        "{{count}} Position wird nicht berücksichtigt: Prüfen Sie Menge, Preis und Rabatt.",
      skipped_other:
        "{{count}} Positionen werden nicht berücksichtigt: Prüfen Sie Menge, Preis und Rabatt.",
      documentDiscountSkipped:
        "Der Rabatt auf das Dokument wird nicht berücksichtigt: Prüfen Sie ihn.",
    },
    errors: {
      invalid: "Geben Sie eine Zahl ein",
      positive: "Muss größer als null sein",
      out_of_range:
        "Der Dokumentbetrag ist zu groß. Verringern Sie Menge oder Preis.",
      discount_both: "Rabatt entweder in Prozent oder als Betrag",
      discount_exceeds: "Der Rabatt ist größer als der Betrag",
      percentMax: "Höchstens 100 %",
      tooLong: "Höchstens {{max}} Zeichen",
    },
  },
  documentGenerator: {
    title: "Dokument aus Vorlage",
    description:
      "Wählen Sie eine Word-Vorlage: Die Platzhalter darin werden mit den Daten des Dokuments gefüllt. Vor dem Herunterladen können Sie die Werte korrigieren.",
    template: "Vorlage",
    ownFile: "Eigene .docx-Datei",
    fileLabel: "Vorlagendatei",
    fileHint: "Word-Datei .docx mit Platzhaltern wie {customer.name}",
    reading: "Vorlage wird gelesen…",
    loadFailed:
      "Die Vorlage wurde nicht geladen. Prüfen Sie die Verbindung und versuchen Sie es erneut.",
    retry: "Erneut versuchen",
    notDocx: "Das ist keine Word-Datei .docx, oder die Datei ist beschädigt.",
    fillFailed:
      "Die Vorlage konnte nicht ausgefüllt werden. Prüfen Sie sie in Word und wählen Sie sie erneut aus.",
    tooLarge:
      "Die Vorlage ist zu groß: Entpackt ist sie größer als {{size}} MB.",
    tooComplex:
      "Die Vorlage ist für den Generator zu komplex: Sie enthält mehr als {{tags}} Platzhalter oder zu viel Text.",
    unreadable:
      "Die Datei konnte nicht als Vorlage gelesen werden. Öffnen Sie sie in Word, speichern Sie sie als .docx und wählen Sie sie erneut aus.",
    choose:
      "Wählen Sie eine Vorlage, um ihre Platzhalter und die Vorschau zu sehen.",
    fields: "Platzhalter der Vorlage",
    fieldsHint:
      "Die Werte stammen aus dem Dokument. Eine Korrektur hier gilt nur für diese Datei, das Dokument ändert sich nicht.",
    noTags:
      "Die Vorlage enthält keine Platzhalter: Die Datei wird unverändert heruntergeladen.",
    read_one: "Vorlage gelesen: {{count}} Platzhalter.",
    read_other: "Vorlage gelesen: {{count}} Platzhalter.",
    issues_one:
      "Die Vorlage enthält {{count}} Fehler: Er ist beim Platzhalter markiert. Korrigieren Sie die Vorlage in Word und wählen Sie sie erneut aus.",
    issues_other:
      "Die Vorlage enthält {{count}} Fehler: Sie sind bei den Platzhaltern markiert. Korrigieren Sie die Vorlage in Word und wählen Sie sie erneut aus.",
    issuesTitle: "Fehler in der Vorlage",
    issue: {
      unknown:
        "Diesen Platzhalter gibt es nicht. Korrigieren Sie den Namen in der Vorlage: Die verfügbaren Platzhalter finden Sie unter „Platzhalter zum Einfügen“.",
      unknownInLoop:
        "In den Dokumentpositionen gibt es diesen Platzhalter nicht. Die verfügbaren stehen in der Gruppe „Dokumentpositionen“ der Platzhalterliste.",
      raw: "Platzhalter mit @ werden nicht unterstützt: Entfernen Sie das @ in der Vorlage.",
      unclosed_tag:
        "Der Platzhalter ist nicht geschlossen: Nach dem Namen fehlt }.",
      unopened_tag:
        "Der Platzhalter ist nicht geöffnet: Vor dem Namen fehlt {.",
      duplicate_open_tag: "Eine { zu viel im Platzhalter.",
      duplicate_close_tag: "Eine } zu viel im Platzhalter.",
      unclosed_loop:
        "Der Block ist nicht geschlossen: Es fehlt ein Platzhalter mit / und demselben Namen.",
      unopened_loop:
        "Blockende ohne Anfang: Es fehlt ein Platzhalter mit # und demselben Namen.",
      closing_tag_does_not_match_opening_tag:
        "Das Blockende passt nicht zum Anfang: Die Namen nach # und / müssen gleich sein.",
      unbalanced_loop_tags:
        "Blöcke überschneiden sich: Schließen Sie den inneren Block vor dem äußeren.",
      other: "Der Platzhalter ist fehlerhaft geschrieben.",
    },
    loop_one: "{{count}} Position, aus dem Dokument übernommen",
    loop_other: "{{count}} Positionen, aus dem Dokument übernommen",
    preview: "Vorschau",
    previewTitle: "Vorschau des Dokuments „{{name}}“",
    previewUpdating: "Vorschau wird aktualisiert…",
    previewFailed:
      "Die Vorschau ist fehlgeschlagen. Sie können die Datei trotzdem herunterladen und in Word öffnen.",
    previewEmpty: "Hier erscheint das Dokument mit Ihren Werten.",
    download: ".docx herunterladen",
    downloadBlocked: "Korrigieren Sie zuerst die Fehler in der Vorlage",
    downloadNoTemplate: "Wählen Sie zuerst eine Vorlage",
    reference: "Platzhalter zum Einfügen",
    referenceHint:
      "Fügen Sie einen Platzhalter unverändert samt Klammern in die Word-Vorlage ein. Dokumentpositionen wiederholen sich zwischen {#lines} und {/lines}.",
    groups: {
      document: "Dokument",
      lines: "Dokumentpositionen",
      fields: "Weitere Felder",
    },
    document: {
      number: "Nummer",
      date: "Datum",
      dateLong: "Datum in Worten",
      currency: "Währung",
      net: "Betrag ohne Steuer",
      tax: "Steuer",
      total: "Gesamtbetrag",
      totalInWords: "Gesamtbetrag in Worten",
      draft: "ohne Nummer",
    },
    party: {
      name: "Vollständiger Name",
      code: "EDRPOU-Code oder RNOKPP",
      vatIpn: "Umsatzsteuer-Nummer",
      iban: "IBAN",
      bankName: "Bank",
      address: "Adresse",
      phone: "Telefon",
      email: "E-Mail",
      signerPosition: "Position des Unterzeichners",
      signerName: "Unterzeichner (vollständiger Name)",
      representedBy: "Vertreten durch",
      basis: "Handelnd auf Grundlage von",
      clause: "Partei im Vertragstext",
      signature: "Unterschriftszeile „Olena KOVAL“",
    },
    line: {
      no: "Nr.",
      name: "Bezeichnung",
      quantity: "Menge",
      unit: "Einheit",
      price: "Preis",
      discount: "Rabatt",
      tax: "Steuer",
      net: "Betrag ohne Steuer",
      total: "Betrag",
    },
  },
  numbering: {
    title: "Nummerierung der Dokumente",
    noNumber: "Ohne Nummer",
    seriesList: "Dokumentarten",
    emptyTitle: "Noch nichts zu nummerieren",
    emptyDescription:
      "Nummernkreise erscheinen hier, sobald es im Projekt Dokumente mit Nummern gibt.",
    template: "Nummernvorlage",
    templateHint:
      "Platzhalter: {YYYY} Jahr, {YY} Jahr zweistellig, {MM} Monat, {BRANCH} Code der Niederlassung, {####} vierstelliger Zähler.",
    tokens: "Platzhalter einfügen",
    tokenNames: {
      YYYY: "Jahr",
      YY: "Jahr zweistellig",
      MM: "Monat",
      BRANCH: "Code der Niederlassung",
      counter: "Zähler",
    },
    insertToken: "{{token}} einfügen, {{name}}",
    resetYearly: "Jedes Jahr ab 1",
    resetYearlyHint:
      "Der Zähler beginnt in jedem Kalenderjahr des Dokumentdatums bei 1.",
    perBranch: "Separat für jede Niederlassung",
    perBranchHint:
      "Jede Niederlassung hat ihren eigenen Zähler, ihr Code steht in der Nummer.",
    preview: "Nächste Nummer",
    previewHint: "Sofern niemand vorher ein Dokument bucht.",
    previewBranch: "Niederlassung für die Vorschau",
    noBranch: "Ohne Niederlassung",
    previewFailed: "Der Zähler konnte nicht abgerufen werden",
    saved: "Nummerierung gespeichert",
    readOnly:
      "Sie sehen die Nummerierung, ändern kann sie aber nur, wer die Berechtigung für Einstellungen hat.",
    issues: {
      required: "Geben Sie eine Vorlage an",
      too_long: "Höchstens {{max}} Zeichen",
      unknown_token: "Unbekannter Platzhalter oder Klammer ohne Gegenstück",
      counter_required: "Fügen Sie einen Zähler hinzu, zum Beispiel {####}",
      counter_duplicate: "Es darf nur einen Zähler geben",
      year_required:
        "Fügen Sie das Jahr {YYYY} oder {YY} hinzu: Sonst wiederholen sich die Nummern im nächsten Jahr",
      branch_required:
        "Fügen Sie den Code der Niederlassung {BRANCH} hinzu: Sonst überschneiden sich die Nummern verschiedener Niederlassungen",
    },
  },
  // `print.sheet`: текст аркуша мовою документа, а не інтерфейсу (SPEC §11).
  print: {
    action: "Drucken",
    notReady: "Das Blatt wird noch geladen",
    preview: "Druckvorschau",
    sheetLabel: "Blatt zum Drucken",
    actualSize: "Originalgröße",
    loading: "Blatt wird geladen",
    sheet: {
      watermark: {
        draft: "Entwurf",
        cancelled: "Storniert",
      },
      state: {
        draft: "Entwurf: Das Dokument ist noch nicht gebucht",
        cancelled: "Das Dokument ist storniert",
      },
      number: "Nr. {{number}}",
      noNumber: "(ohne Nummer)",
      date: "vom {{date}}",
      dueDate: "Zahlbar bis {{date}}",
      supplier: "Lieferant",
      buyer: "Käufer",
      logo: "Logo: {{name}}",
      stamp: "Stempel: {{name}}",
      edrpou: "EDRPOU-Code",
      rnokpp: "RNOKPP",
      vatIpn: "USt-IdNr.",
      iban: "IBAN",
      phone: "Tel.",
      vatPayer: "Mehrwertsteuerpflichtig",
      notVatPayer: "Nicht mehrwertsteuerpflichtig",
      position: "Nr.",
      name: "Waren (Arbeiten, Leistungen)",
      quantity: "Menge",
      unit: "Einh.",
      price: "Preis",
      discount: "Rabatt",
      tax: "Steuer",
      sum: "Betrag",
      empty: "Das Dokument enthält keine Positionen",
      inWords: "Gesamtbetrag in Worten: {{amount}}",
      accountant: "Hauptbuchhalter",
      signature: "Unterschrift",
      party: {
        title: "Angaben und Unterschriften der Parteien",
        customer: "Auftraggeber",
        contractor: "Auftragnehmer",
        representedBy: "vertreten durch {{value}}",
        basis: "handelnd auf Grundlage {{value}}",
        as: "(nachfolgend „{{role}}“)",
      },
    },
  },
  partyDetails: {
    kind: "Art",
    name: "Vollständiger Name",
    nameHint: {
      legal: "Wie in den Dokumenten: Zoriana Logistics LLC",
      fop: "Wie in den Dokumenten: Einzelunternehmerin Olena Kovalenko",
    },
    vatIpnHint:
      "Leer lassen, wenn die Partei nicht mehrwertsteuerpflichtig ist",
    address: "Adresse",
    signer: "Unterzeichner",
    signerPosition: "Position des Unterzeichners",
    signerName: "Unterzeichner (vollständiger Name)",
    signerNameHint: "Nachname, Vorname, Vatersname",
    signature: "Unterschrift auf Dokumenten: {{name}}",
    // Значення йде в український текст договору, тому відмінок лишається, як в en.
    representedBy: "Vertreten durch (Genitiv)",
    representedByHint: "Position und vollständiger Name wie im Dokument",
    basis: "Handelnd auf Grundlage von",
    basisHint:
      "Satzung, Auszug aus dem Staatsregister, Vollmacht Nr. 12 vom 01.10.2026",
    filled_one:
      "{{count}} leeres Feld ausgefüllt. Ihre Eingaben bleiben unverändert.",
    filled_other:
      "{{count}} leere Felder ausgefüllt. Ihre Eingaben bleiben unverändert.",
    nothingToFill:
      "Keine leeren Felder, die sich ausfüllen lassen: Es wurde nichts geändert.",
    role: "Unser Unternehmen im Dokument",
    roles: {
      customer: "Auftraggeber",
      contractor: "Auftragnehmer",
    },
    ours: "{{role}}: unser Unternehmen",
  },
  periodLock: {
    title: "Gesperrte Zeiträume",
    description:
      "Dokumente mit einem Datum in einem gesperrten Zeitraum können weder erstellt noch geändert werden. Ein Fehler in einem solchen Dokument wird durch eine Gegenbuchung mit heutigem Datum korrigiert.",
    statusClosed: "Gesperrt bis einschließlich {{date}}.",
    statusOpen: "Keine gesperrten Zeiträume.",
    readOnly:
      "Gesperrte Zeiträume kann nur ändern, wer die Berechtigung für ihre Einstellung hat.",
    unsupported:
      "Der Server dieser Anwendung führt keine gesperrten Zeiträume.",
    lockedThrough: "Gesperrt bis",
    companyDay:
      "Im Unternehmen ist jetzt der {{date}}: Tage richten sich nach dessen Zeitzone ({{zone}}).",
    lockedThroughHint:
      "Der letzte gesperrte Tag. Leer lassen, wenn keine Zeiträume gesperrt sind. Der heutige Tag bleibt offen.",
    closeMonth: "{{month}} sperren",
    reason: "Grund für die Entsperrung",
    reasonHint:
      "Sie entsperren einen bereits gesperrten Zeitraum: Der Grund wird im Prüfprotokoll erfasst.",
    saved: "Gesperrter Zeitraum gespeichert",
    future:
      "Sperren lassen sich nur vergangene Tage: Der heutige Tag bleibt offen",
    dateHint:
      "Der Zeitraum bis {{date}} ist gesperrt: Das Datum muss später liegen",
    dateHintException:
      "Der Zeitraum bis {{date}} ist gesperrt, für Sie gilt eine Ausnahme bis {{until}}",
    banner: {
      title: "Zeitraum gesperrt bis {{date}}",
      locked:
        "Das Dokumentdatum {{date}} liegt in einem gesperrten Zeitraum: Das Dokument kann nicht geändert, gebucht oder storniert werden.",
      exception:
        "Für Sie gilt eine Ausnahme bis {{until}}. Grund: {{reason}}. Jede Änderung wird im Prüfprotokoll erfasst.",
      error:
        "Der gesperrte Zeitraum konnte nicht geprüft werden. Der Server lässt ein Dokument aus einem gesperrten Zeitraum trotzdem nicht ändern.",
      retry: "Erneut versuchen",
    },
    years: {
      title: "Geschäftsjahre des Unternehmens",
      description: "Das Geschäftsjahr des Unternehmens beginnt am {{date}}.",
      listLabel: "Geschäftsjahre",
      range: "{{from}} bis {{to}}",
      closed: "Gesperrt",
      partly: "Gesperrt bis {{date}}",
      open: "Offen",
      current: "Laufendes Jahr, noch nicht beendet",
      close: "Jahr {{year}} sperren",
      closeTitle: "Jahr {{year}} sperren?",
      closeDescription:
        "Dokumente mit einem Datum bis einschließlich {{date}} lassen sich nicht mehr ändern. Mit Angabe eines Grundes können Sie den Zeitraum wieder entsperren.",
      done: "Jahr {{year}} gesperrt",
    },
    exceptions: {
      title: "Ausnahmen",
      description:
        "Eine befristete Erlaubnis für eine Person, Dokumente eines gesperrten Zeitraums zu ändern, für höchstens {{days}} Tage. Der Grund und jede Änderung werden im Prüfprotokoll erfasst.",
      listLabel: "Gültige Ausnahmen",
      empty: "Keine gültigen Ausnahmen.",
      grant: "Ausnahme erteilen",
      grantTitle: "Neue Ausnahme",
      grantDescription:
        "Die Person kann Dokumente eines gesperrten Zeitraums bis zum angegebenen Zeitpunkt ändern.",
      user: "Für wen",
      userMissing: "Eine Person aus dem Unternehmen",
      duration: "Wie lange",
      durations: {
        hour: "Für eine Stunde",
        day: "Bis Tagesende",
        date: "Bis zu einem Datum",
      },
      untilDate: "Bis einschließlich",
      untilDateHint: "Spätestens {{date}}",
      reason: "Grund",
      reasonHint:
        "Wird zusammen mit jeder Änderung im Rahmen der Ausnahme im Prüfprotokoll erfasst",
      until: "Bis {{until}}",
      grantedBy: "Erteilt von {{name}}, {{at}}",
      granted: "Die Ausnahme für {{name}} gilt bis {{until}}",
      revoke: "Widerrufen",
      revokeLabel: "Ausnahme für {{name}} widerrufen",
      revoked: "Die Ausnahme für {{name}} wurde widerrufen",
      noCreate: "Ausnahmen erteilen kann nur, wer die Berechtigung dafür hat",
      noDelete: "Ausnahmen widerrufen kann nur, wer die Berechtigung dafür hat",
      errors: {
        duplicate:
          "Diese Person hat bereits eine gültige Ausnahme: Widerrufen Sie sie, um eine neue zu erteilen",
        not_found: "Diese Person gehört nicht zum Unternehmen",
        past: "Dieser Zeitpunkt ist bereits vorbei",
        too_far: "Höchstens {{days}} Tage im Voraus",
        invalid: "Geben Sie ein Datum an",
      },
    },
  },
} satisfies ErpUiTranslation<
  typeof ukDocuments &
    typeof ukDocumentLines &
    typeof ukDocumentGenerator &
    typeof ukNumbering &
    typeof ukPrint &
    typeof ukParty &
    typeof ukPeriodLock
>
