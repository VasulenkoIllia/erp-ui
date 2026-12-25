/**
 * Рядки кіта німецькою, що завжди в пам'яті (простір імен `erp-ui`, ADR-0110): каркас застосунку й загальні
 * рядки компонентів, назви кольорів даних. Ті самі ключі, що в `i18n-uk-base.ts` і `i18n-uk-data-colors.ts`;
 * входять у `lib/i18n-de`. Множина: `_one/_other`.
 */
import type { ErpUiTranslation } from "@/registry/lib/i18n-uk"
import type { ukBase } from "@/registry/lib/i18n-uk-base"
import type { ukDataColors } from "@/registry/lib/i18n-uk-data-colors"

export const deBase = {
  common: {
    close: "Schließen",
    loading: "Wird geladen",
    table: "Tabelle",
    more: "Mehr",
    copied: "Kopiert",
    copyFailed:
      "Kopieren fehlgeschlagen. Markieren und kopieren Sie den Text manuell",
    showOptions: "Optionen anzeigen",
    clear: "Leeren",
    yes: "Ja",
    no: "Nein",
    notInList: "nicht in der Liste",
  },
  nav: {
    title: "Navigation",
    description: "Bereiche der Anwendung",
    toggle: "Menü ein- oder ausklappen",
  },
  breadcrumb: {
    label: "Pfad zur Seite",
  },
  shell: {
    skipToContent: "Zum Inhalt springen",
    mainNav: "Hauptnavigation",
    bottomNav: "Schnellzugriff",
    more: "Mehr",
  },
  commandPalette: {
    open: "Suche und Befehle",
    placeholder: "Bereich oder Aktion suchen…",
    label: "Befehlspalette",
    empty: "Nichts gefunden",
    navigate: "auswählen",
    run: "ausführen",
    close: "schließen",
    openSection: "Öffnen: {{section}}",
    recordGroup: "Geöffneter Datensatz: {{name}}",
  },
  notifications: {
    label_one: "Benachrichtigungen: {{count}} neue",
    label_other: "Benachrichtigungen: {{count}} neue",
    labelNone: "Benachrichtigungen",
    title: "Benachrichtigungen",
    empty: "Keine neuen Benachrichtigungen",
  },
  userMenu: {
    label: "Benutzermenü: {{name}}, {{initials}}",
    signOut: "Abmelden",
  },
  company: {
    label: "Unternehmen",
    switch: "Unternehmen wechseln",
  },
  appearance: {
    palette: "Farbpalette",
    theme: "Design",
    density: "Dichte",
    language: "Sprache",
    darkSidebar: "Dunkle Seitenleiste",
    asProject: "Wie im Projekt",
    asCompany: "Wie im Unternehmen",
  },
  palettes: {
    sapphire: "Saphir",
    graphite: "Graphit",
    indigo: "Indigo",
    teal: "Türkis",
    terracotta: "Terrakotta",
  },
  themes: {
    light: "Hell",
    dark: "Dunkel",
    system: "Wie im System",
  },
  densities: {
    comfortable: "Normal",
    compact: "Kompakt",
  },
  pageState: {
    empty: {
      title: "Hier ist noch nichts",
      description:
        "Erstellen Sie den ersten Datensatz, dann erscheint er in dieser Liste.",
    },
    noResults: {
      title: "Nichts gefunden",
      description:
        "Kein Datensatz entspricht den Filtern. Ändern Sie die Bedingungen oder setzen Sie die Filter zurück.",
      reset: "Filter zurücksetzen",
    },
    error: {
      title: "Daten konnten nicht geladen werden",
      description:
        "Auf dem Server oder im Netzwerk ist ein Fehler aufgetreten. Ihre Daten sind nicht verloren.",
      retry: "Erneut versuchen",
      reload: "Seite neu laden",
    },
    chunk: {
      title: "Die Seite muss neu geladen werden",
      description:
        "Die Anwendung wurde möglicherweise aktualisiert, während die Seite geöffnet war. Laden Sie sie neu, um fortzufahren.",
      futileTitle: "Neu laden hat nicht geholfen",
      futileDescription:
        "Dieser Teil der Anwendung lässt sich weiterhin nicht laden. Versuchen Sie es in einer Minute erneut oder wenden Sie sich an Ihren Administrator.",
      unsavedWarning:
        "Es gibt ungespeicherte Änderungen. Beim Neuladen gehen sie verloren.",
      reloadAnyway: "Trotzdem neu laden",
      keepEditing: "Nicht neu laden",
    },
    forbidden: {
      title: "Kein Zugriff",
      description:
        "Dieser Bereich ist für Ihre Rolle nicht verfügbar. Wenden Sie sich an den Administrator Ihres Unternehmens.",
    },
    offline: {
      title: "Keine Verbindung",
      description:
        "Prüfen Sie Ihre Internetverbindung. Sobald die Verbindung wieder steht, werden die Daten aktualisiert.",
      retry: "Erneut prüfen",
    },
    notFound: {
      title: "Seite nicht gefunden",
      description:
        "Möglicherweise ist der Link veraltet oder der Datensatz wurde gelöscht.",
    },
    loading: "Daten werden geladen",
  },
  dataTable: {
    rows_one: "{{value}} Datensatz",
    rows_other: "{{value}} Datensätze",
    refreshing: "Wird aktualisiert…",
    updatedAt: "Aktualisiert um {{time}}",
    refresh: "Aktualisieren",
    loadingRow: "Zeile wird geladen",
    windowFailed: "Zeilen {{from}} bis {{to}} konnten nicht geladen werden.",
    range: "{{from}}-{{to}} von {{total}}",
    previous: "Vorherige Seite",
    next: "Nächste Seite",
    pagination: "Seiten: {{label}}",
    sortBy: "Sortierung",
    ascending: "{{column}}, aufsteigend",
    descending: "{{column}}, absteigend",
  },
  objectPage: {
    details: "Details",
    tabs: "Bereiche des Datensatzes",
  },
  recordHeader: {
    stepOf: "{{step}} von {{total}}",
    stepDone: "erledigt",
  },
  ra: {
    notification: {
      updated: "Änderungen gespeichert",
      created: "Datensatz erstellt",
      deleted: "Datensatz gelöscht",
      item_doesnt_exist: "Der Datensatz existiert nicht",
      http_error: "Fehler bei der Verbindung zum Server",
      logged_out: "Die Sitzung ist abgelaufen. Melden Sie sich erneut an",
      not_authorized: "Kein Zugriff auf diese Aktion",
      canceled: "Aktion abgebrochen",
    },
    auth: {
      auth_check_error: "Melden Sie sich an, um fortzufahren",
      sign_in_error: "Anmeldung fehlgeschlagen",
    },
    message: {
      invalid_form: "Das Formular enthält Fehler. Prüfen Sie die Felder",
    },
  },
  conflict: {
    title: "Ein anderer Benutzer hat den Datensatz geändert",
    description:
      "Während Sie bearbeitet haben, hat jemand andere Werte gespeichert. Vergleichen Sie und wählen Sie, was bleiben soll.",
    field: "Feld",
    mine: "Ihre Änderungen",
    theirs: "Jetzt gespeichert",
    overwrite: "Meine Änderungen speichern",
    reload: "Gespeicherte Version übernehmen",
  },
  apiErrors: {
    validation: "Prüfen Sie die markierten Felder",
    unauthenticated: "Die Sitzung ist abgelaufen. Melden Sie sich erneut an",
    forbidden: "Keine ausreichende Berechtigung für diese Aktion",
    not_found: "Datensatz nicht gefunden. Möglicherweise wurde er gelöscht",
    conflict: "Ein anderer Benutzer hat den Datensatz geändert",
    rate_limited: "Zu viele Anfragen. Versuchen Sie es in einer Minute erneut",
    server: "Serverfehler. Versuchen Sie es erneut",
    offline: "Keine Verbindung zum Server",
    challenge_required: "Bestätigung der Anmeldung erforderlich",
    captcha_required: "Bestätigen Sie, dass Sie kein Bot sind",
    token_expired: "Der Link ist abgelaufen. Fordern Sie einen neuen an",
    reauth_required:
      "Bestätigen Sie, dass Sie es sind, und versuchen Sie es erneut",
    password_change_required: "Legen Sie zuerst ein neues Passwort fest",
    factor_required:
      "Ihr Unternehmen verlangt die Zwei-Faktor-Authentifizierung. Fügen Sie zuerst eine andere Methode hinzu",
    last_owner:
      "Im Unternehmen bliebe niemand mit vollen Rechten. Geben Sie zuerst einer anderen Person volle Rechte",
    impersonation_forbidden:
      "Nicht verfügbar, solange Sie im Namen eines anderen Benutzers arbeiten",
    factor_setup_required:
      "Richten Sie zuerst die Zwei-Faktor-Authentifizierung ein",
    ip_not_allowed:
      "Die Anmeldung aus diesem Netzwerk ist durch die Richtlinie Ihres Unternehmens gesperrt. Wenden Sie sich an Ihren Administrator",
    account_blocked:
      "Das Konto ist gesperrt. Wenden Sie sich an den Administrator Ihres Unternehmens.",
    transition_not_allowed:
      "Diese Aktion ist für einen Datensatz in diesem Status nicht möglich",
    method_not_allowed: "Der Server unterstützt diese Aktion nicht",
    pin_limit:
      "Die maximale Zahl angehefteter Datensätze ist erreicht. Lösen Sie einen, um einen anderen anzuheften.",
    restore_conflict:
      "Wiederherstellen nicht möglich: Ein anderer Datensatz hat den Platz dieses Datensatzes eingenommen",
    request_id_reused:
      "Diese Anfrage wurde bereits mit anderen Daten ausgeführt. Prüfen Sie, was gespeichert wurde. Um neue Daten zu senden, öffnen Sie das Formular erneut",
    unknown: "Etwas ist schiefgelaufen. Versuchen Sie es erneut",
    chunk_load:
      "Ein Teil der Anwendung konnte nicht geladen werden. Laden Sie die Seite neu: Möglicherweise gibt es eine neue Version",
    provider: "{{message}} (Antwort des Dienstes: {{provider}})",
  },
  auth: {
    or: "oder",
    failed: "Anmeldung fehlgeschlagen: {{message}}",
    fieldErrors: {
      required: "Füllen Sie dieses Feld aus",
      invalid: "Prüfen Sie den Wert",
      weak: "Das Passwort ist zu einfach. Machen Sie es länger",
      same: "Das neue Passwort muss sich vom temporären unterscheiden",
      taken:
        "Es gibt bereits ein Konto mit dieser E-Mail-Adresse. Melden Sie sich an",
      reused: "Dieses Passwort wurde bereits verwendet. Wählen Sie ein neues",
      tooLong: "Der Text ist zu lang. Kürzen Sie ihn",
      type: "Wählen Sie ein Bild",
      tooLarge: "Die Datei ist zu groß",
    },
    session: {
      title: "Die Sitzung läuft bald ab",
      idleTitle: "Sind Sie noch da?",
      description: "In {{time}} melden wir Sie ab, um Ihre Daten zu schützen.",
      extend: "Weiterarbeiten",
      signOut: "Abmelden",
      signOutFailed:
        "Abmelden fehlgeschlagen. Prüfen Sie die Verbindung und versuchen Sie es erneut.",
      signedOut: "Sie haben sich abgemeldet",
      meFailedTitle: "Profil konnte nicht geladen werden",
      meFailedDescription:
        "Möglicherweise sind Sie bereits angemeldet. Prüfen Sie die Verbindung und versuchen Sie es erneut.",
    },
    reauth: {
      title: "Bestätigen Sie, dass Sie es sind",
      description: "Diese Aktion erfordert eine erneute Bestätigung.",
      code: "Code aus der App",
      submit: "Bestätigen",
      usePassword: "Mit Passwort bestätigen",
      useCode: "Mit Code bestätigen",
      cancelled: "Aktion nicht ausgeführt: Bestätigung abgebrochen",
    },
    account: {
      passwordTitle: "Passwort",
      currentPassword: "Aktuelles Passwort",
      newPassword: "Neues Passwort",
      changePassword: "Passwort ändern",
      passwordChanged: "Passwort geändert",
      wrongCurrent: "Das aktuelle Passwort ist falsch",
      emailTitle: "E-Mail-Adresse für die Anmeldung",
      newEmail: "Neue E-Mail-Adresse",
      emailCode:
        "Geben Sie den Code ein, der an {{destination}} gesendet wurde.",
      emailChanged:
        "E-Mail-Adresse geändert; an die alte Adresse wurde eine Nachricht gesendet",
      dataTitle: "Ihre Daten",
      dataDescription:
        "Ein Archiv mit allen Ihren Daten oder die vollständige Löschung des Kontos (DSGVO).",
      export: "Meine Daten herunterladen",
      exportQueued:
        "Das Archiv wird vorbereitet. Der Link wird an {{email}} gesendet",
      delete: "Konto löschen",
      deleteTitle: "Konto endgültig löschen?",
      deleteDescription:
        "Das Konto und der Zugriff auf alle Unternehmen werden unwiderruflich gelöscht. Die Dokumente der Unternehmen bleiben in den Unternehmen.",
      deleteConfirm: "Geben Sie zur Bestätigung {{word}} ein",
      deleteWord: "LÖSCHEN",
      deleteSubmit: "Konto löschen",
      cancel: "Abbrechen",
    },
    impersonation: {
      action: "Anmelden als…",
      actionFor: "Anmelden als {{name}}",
      title: "Als {{name}} anmelden?",
      description:
        "Sie sehen die Anwendung so, wie {{name}} sie sieht. Passwort, E-Mail-Adresse und Anmeldemethoden können nicht geändert werden. Alle Aktionen werden unter Ihrem Namen protokolliert.",
      reasonLabel: "Grund",
      reasonHint:
        "Zum Beispiel die Nummer der Support-Anfrage. Der Grund und Ihr Name werden im Prüfprotokoll gespeichert.",
      submit: "Als {{name}} anmelden",
      region: "Modus „Anmelden als…“",
      banner: "Sie arbeiten als {{name}}.",
      bannerHint:
        "Alle Aktionen werden unter Ihrem Namen protokolliert ({{admin}}).",
      stop: "Zurück zu meinem Konto",
      started: "Sie arbeiten als {{name}}",
      stopped: "Sie sind zu Ihrem Konto zurückgekehrt",
    },
    brand: {
      terms: "Nutzungsbedingungen",
      privacy: "Datenschutzerklärung",
      support: "Support: {{email}}",
      legal: "Rechtliches",
    },
  },
  currency: {
    placeholder: "Code oder Name suchen",
    empty: "Währung nicht gefunden",
  },
  timezone: {
    placeholder: "Stadt oder UTC suchen",
    empty: "Zeitzone nicht gefunden",
  },
  inbox: {
    title: "Benachrichtigungen",
    listLabel: "Benachrichtigungen",
    filterLabel: "Welche Benachrichtigungen anzeigen",
    all: "Alle",
    unread: "Ungelesen",
    unreadCount: "Ungelesen: {{count}}",
    markAllRead: "Alle als gelesen markieren",
    allRead: "Alle als gelesen markiert",
    markRead: "Als gelesen markieren",
    markUnread: "Als ungelesen markieren",
    markReadFor: "Als gelesen markieren: {{title}}",
    markUnreadFor: "Als ungelesen markieren: {{title}}",
    new: "Neu",
    empty: "Keine Benachrichtigungen.",
    emptyUnread: "Alles gelesen.",
    showAll: "Alle Benachrichtigungen",
    shown: "{{shown}} von {{total}} angezeigt",
    more: "Mehr anzeigen",
  },
  dates: {
    openCalendar: "Im Kalender auswählen",
    day: "TT",
    month: "MM",
    year: "JJJJ",
    timePlaceholder: "hh:mm",
    period: "Zeitraum",
    rangeFrom: "Von",
    rangeTo: "Bis",
    rangeAny: "Beliebiger Zeitraum",
    rangePresets: "Schnellauswahl",
    rangeCalendar: "Zeitraum im Kalender auswählen",
    done: "Fertig",
    today: "Heute",
    selected: "ausgewählt",
    presets: {
      today: "Heute",
      yesterday: "Gestern",
      thisWeek: "Diese Woche",
      lastWeek: "Letzte Woche",
      last7Days: "Letzte 7 Tage",
      last30Days: "Letzte 30 Tage",
      thisMonth: "Dieser Monat",
      lastMonth: "Letzter Monat",
      thisQuarter: "Dieses Quartal",
      lastQuarter: "Letztes Quartal",
      thisYear: "Dieses Jahr",
      lastYear: "Letztes Jahr",
    },
  },
  confirm: {
    cancel: "Abbrechen",
    typeToConfirm: "Geben Sie zur Bestätigung „{{word}}“ ein",
    wordMismatch: "Geben Sie „{{word}}“ genau so ein, wie es dasteht",
    undo: "Rückgängig",
  },
  forms: {
    unsavedTitle: "Ohne Speichern verlassen?",
    unsavedDescription:
      "Die Änderungen auf dieser Seite sind nicht gespeichert. Wenn Sie die Seite verlassen, gehen sie verloren.",
    unsavedLeave: "Ohne Speichern verlassen",
    unsavedStay: "Bleiben",
    errorSummary_one: "Beheben Sie {{count}} Fehler",
    errorSummary_other: "Beheben Sie {{count}} Fehler",
    noChanges: "Keine Änderungen zum Speichern",
  },
  phone: {
    country: "Land",
    otherCountries: "Weitere Länder",
  },
  validation: {
    required: "Füllen Sie dieses Feld aus",
    edrpou: {
      length: "Der EDRPOU-Code muss 8 Ziffern haben",
      checksum: "Fehler im EDRPOU-Code: Die Prüfziffer stimmt nicht",
    },
    rnokpp: {
      length: "Die RNOKPP muss 10 Ziffern haben",
      checksum: "Fehler in der RNOKPP: Die Prüfziffer stimmt nicht",
    },
    vatIpn: {
      length: "Die Umsatzsteuer-Nummer muss 12 Ziffern haben",
      checksum:
        "Fehler in der Umsatzsteuer-Nummer: Die Prüfziffer stimmt nicht",
    },
    iban: {
      country: "Eine ukrainische IBAN beginnt mit UA",
      length: "Die IBAN muss UA und 27 Ziffern enthalten",
      checksum: "Fehler in der IBAN: Prüfen Sie die Ziffern",
    },
    phone: {
      incomplete: "Die Nummer ist unvollständig",
      invalid: "Diese Nummer gibt es nicht. Prüfen Sie Vorwahl und Ziffern",
    },
    email: "Prüfen Sie die Adresse: Sie sollte wie name@example.com aussehen",
    date: {
      incomplete: "Geben Sie das vollständige Datum ein: {{format}}",
      invalid: "Dieses Datum gibt es nicht. Prüfen Sie Tag und Monat",
      min: "Frühestens {{date}}",
      max: "Spätestens {{date}}",
      order: "Das Ende des Zeitraums darf nicht vor dem Beginn liegen",
    },
    time: {
      invalid: "Geben Sie die Uhrzeit im Format hh:mm ein, von 00:00 bis 23:59",
    },
    number: {
      min: "Mindestens {{min}}",
      max: "Höchstens {{max}}",
      whole: "Nur ganze Zahlen",
    },
  },
  documentGenerator: {
    action: "Dokument aus Vorlage",
  },
  dataColors: {
    gray: "Grau",
    brown: "Braun",
    orange: "Orange",
    yellow: "Gelb",
    green: "Grün",
    teal: "Türkis",
    blue: "Blau",
    purple: "Lila",
    pink: "Rosa",
    red: "Rot",
  },
} satisfies ErpUiTranslation<typeof ukBase & typeof ukDataColors>
