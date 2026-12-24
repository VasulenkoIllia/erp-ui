/**
 * Рядки кіта німецькою (простір імен `erp-ui`, ADR-0110): списки, вибір і форма запису, гарячі клавіші,
 * кошик, імпорт і експорт. Ті самі ключі, що в `i18n-uk-lists.ts`, `i18n-uk-records.ts`,
 * `i18n-uk-shortcuts.ts`, `i18n-uk-trash.ts` і `i18n-uk-import.ts`; входять у `lib/i18n-de`.
 * Множина: `_one/_other`.
 */
import type { ErpUiTranslation } from "@/registry/lib/i18n-uk"
import type { ukImport } from "@/registry/lib/i18n-uk-import"
import type { ukLists } from "@/registry/lib/i18n-uk-lists"
import type { ukRecords } from "@/registry/lib/i18n-uk-records"
import type { ukShortcuts } from "@/registry/lib/i18n-uk-shortcuts"
import type { ukTrash } from "@/registry/lib/i18n-uk-trash"

export const deLists = {
  filterBar: {
    filters: "Filter",
    activeCount_one: "{{count}} aktiv",
    activeCount_other: "{{count}} aktiv",
    active: "Aktive Filter",
    remove: "Filter „{{label}}“ entfernen",
    clearAll: "Filter zurücksetzen",
    staleFilter:
      "Der Server kann nicht filtern nach: {{fields}}. Der Filter wurde entfernt.",
    staleSort:
      "Der Server kann nach diesem Feld nicht sortieren. Die Sortierung wurde zurückgesetzt.",
    clearDraft: "Leeren",
    apply: "Anwenden",
    from: "Von",
    to: "Bis",
    fromValue: "ab {{value}}",
    toValue: "bis {{value}}",
    between: "von {{from}} bis {{to}}",
    rangeIssue: "Der Anfang darf nicht nach dem Ende liegen",
  },
  savedViews: {
    label: "Listenansicht",
    menu: "Listenansichten",
    standard: "Standard",
    modified: "geändert",
    byDefault: "voreingestellt",
    save: "Änderungen in der Ansicht speichern",
    saveAs: "Als neue Ansicht speichern…",
    rename: "Umbenennen…",
    makeDefault: "Standardmäßig öffnen",
    delete: "Ansicht löschen",
    loading: "Ansichten werden geladen…",
    loadFailed: "Ansichten konnten nicht geladen werden",
    retry: "Erneut versuchen",
    created: "Ansicht „{{name}}“ gespeichert",
    updated: "Änderungen in der Ansicht „{{name}}“ gespeichert",
    renamed: "Ansicht in „{{name}}“ umbenannt",
    defaultSet: "„{{name}}“ wird standardmäßig geöffnet",
    deleted: "Ansicht „{{name}}“ gelöscht",
    restored: "Ansicht „{{name}}“ wiederhergestellt",
    failed: "Ansicht konnte nicht gespeichert werden: {{message}}",
    deleteFailed: "Ansicht konnte nicht gelöscht werden: {{message}}",
    dialog: {
      createTitle: "Neue Ansicht",
      createDescription:
        "Die Ansicht merkt sich Registerkarte, Filter, Suche und Sortierung. Nur Sie sehen sie.",
      renameTitle: "Ansicht umbenennen",
      name: "Name",
      isDefault: "Diese Ansicht standardmäßig öffnen",
      submit: "Speichern",
      cancel: "Abbrechen",
      duplicate: "Eine Ansicht mit diesem Namen gibt es bereits",
      tooLong: "Höchstens {{max}} Zeichen",
    },
  },
  rowActions: {
    column: "Aktionen",
  },
  selection: {
    column: "Auswahl",
    selectPage: "Zeilen auf dieser Seite auswählen",
    selectAll: "Alle Treffer des Filters auswählen",
    row: "{{label}} auswählen",
    selected: "Ausgewählt: {{value}}",
    selectedAll: "Alle Treffer des Filters ausgewählt: {{value}}",
    selectAllMatching: "Alle {{value}} auswählen",
    clear: "Auswahl aufheben",
  },
  jobs: {
    queued: "In der Warteschlange…",
    progress: "{{done}} von {{total}}",
    done: "Fertig: {{value}}",
    partial: "Fertig: {{done}} von {{total}}, fehlgeschlagen: {{failed}}",
    failed: "Ausführung fehlgeschlagen: {{message}}",
    pollFailed: "Keine Verbindung zum Server, wird erneut geprüft",
    statusLost:
      "Status des Vorgangs konnte nicht abgerufen werden: {{message}}. Der Vorgang ist möglicherweise abgeschlossen, aktualisieren Sie die Liste.",
    details: "Details",
    retry: "Wiederholen ({{value}})",
    retryFailed: "Wiederholung fehlgeschlagen: {{message}}",
    failuresTitle: "Fehlgeschlagen: {{value}}",
    failuresDescription:
      "Diese Datensätze hat die Aktion nicht geändert. Die wiederholbaren waren während des Vorgangs in Bearbeitung oder wurden geändert.",
    unknownResult:
      "Der Server hat nicht gemeldet, wie viele Datensätze geändert wurden. Prüfen Sie die Liste.",
    failuresNotice: "Diese Datensätze hat die Aktion nicht geändert.",
    canRetry: "wiederholbar",
    andMore: "und {{value}} weitere",
    unknownReason: "Anderer Grund ({{code}})",
    close: "Schließen",
  },
  editableCell: {
    edit: "bearbeiten",
    saving: "Wird gespeichert…",
    failed:
      "„{{field}}“ konnte nicht gespeichert werden: {{message}}. Der vorherige Wert ist wiederhergestellt.",
    retry: "Wiederholen",
  },
  pins: {
    column: "Anheften",
    pin: "Oben anheften: {{name}}",
    action: "Oben anheften",
    pinned: "{{name}}: oben in der Liste angeheftet",
    unpinned: "{{name}}: nicht mehr angeheftet",
    limit:
      "Die maximale Zahl angehefteter Datensätze ist erreicht. Lösen Sie einen, um einen anderen anzuheften.",
    failed: "Anheften konnte nicht geändert werden: {{message}}",
  },
  pageSize: {
    label: "Zeilen pro Seite",
  },
  listLayouts: {
    label: "Listendarstellung",
  },
  recordPicker: {
    placeholder: "Auswählen…",
    search: "Suche: {{label}}",
    searchPlaceholder: "Namen eingeben",
    searching: "Suche läuft…",
    found_one: "{{count}} Treffer",
    found_other: "{{count}} Treffer",
    more: "{{shown}} von {{total}} angezeigt. Verfeinern Sie die Suche.",
    empty: "Keine Treffer",
    emptyFor: "Keine Treffer für „{{query}}“",
    create: "„{{query}}“ erstellen",
    createNew: "Neu erstellen…",
    createDenied: "Keine Berechtigung zum Erstellen von Datensätzen",
    loadingValue: "Wird geladen…",
    missing: "Datensatz nicht gefunden",
    valueError: "Datensatz konnte nicht geladen werden",
    valueForbidden: "Kein Zugriff",
    error: "Optionen konnten nicht geladen werden",
    forbidden: "Kein Zugriff auf die Liste",
    offline: "Keine Verbindung zum Server",
    retry: "Erneut versuchen",
    clear: "Leeren: {{label}}",
  },
  multiSelect: {
    placeholder: "Auswählen…",
    search: "Suche: {{label}}",
    searchPlaceholder: "Suchbegriff eingeben",
    loading: "Wird geladen…",
    found_one: "{{count}} Option",
    found_other: "{{count}} Optionen",
    selected: "Ausgewählt: {{count}}",
    empty: "Die Liste ist leer",
    emptyFor: "Keine Treffer für „{{query}}“",
    missing: "Nicht in der Liste",
    error: "Optionen konnten nicht geladen werden",
    forbidden: "Kein Zugriff auf die Liste",
    offline: "Keine Verbindung zum Server",
    retry: "Erneut versuchen",
    clear: "Leeren: {{label}}",
    done: "Fertig",
  },
  copyableValue: {
    copy: "Kopieren: {{label}}",
    empty: "Nicht angegeben",
  },
  recordAccess: {
    shared:
      "Gemeinsamer Datensatz: Ändern kann ihn nur ein Plattformadministrator",
    own: "Der Datensatz ist einer anderen Person zugeordnet: Sie dürfen nur Ihre eigenen Datensätze ändern",
    submitted:
      "Ein gebuchtes Dokument wird nicht geändert: Stornieren Sie es oder erstellen Sie eine Gegenbuchung und legen Sie eine korrigierte Kopie an",
    cancelled:
      "Ein storniertes Dokument wird nicht geändert: Legen Sie eine korrigierte Kopie an",
    linked:
      "Es gibt gebuchte verknüpfte Dokumente: Stornieren Sie diese zuerst",
    amended:
      "Das Dokument wurde bereits korrigiert: Arbeiten Sie mit der korrigierten Kopie",
    reversed: "Für das Dokument gibt es bereits eine Gegenbuchung",
    period_locked:
      "Der Zeitraum ist gesperrt: Dokumente mit einem Datum im gesperrten Zeitraum werden nicht geändert",
    denied: "Diese Aktion ist für diesen Datensatz nicht möglich",
  },
  recordForm: {
    save: "Speichern",
    create: "Erstellen",
    cancel: "Abbrechen",
    notSet: "Nicht angegeben",
    discardTitle: "Ohne Speichern schließen?",
    discardDescription: "Ihre Eingaben im Formular gehen verloren.",
    discardConfirm: "Ohne Speichern schließen",
    discardCancel: "Zurück zum Formular",
    hiddenFields:
      "Speichern fehlgeschlagen: Fehler in Feldern, die nicht im Formular sind ({{fields}}). Wenden Sie sich an den Administrator.",
    reloaded:
      "Das Formular zeigt jetzt die aktuell gespeicherten Werte. Ändern Sie sie bei Bedarf erneut.",
    serverErrors: {
      duplicate: "Ein anderer Datensatz hat bereits diesen Wert",
      tooLong: "Der Wert ist zu lang",
      tooShort: "Der Wert ist zu kurz",
      tooLarge: "Der Wert ist zu groß",
      tooSmall: "Der Wert ist zu klein",
      tooMany: "Zu viele Werte",
      invalid:
        "Der Server hat diesen Wert nicht akzeptiert. Bitte prüfen Sie ihn.",
      periodLocked:
        "Dieser Zeitraum ist gesperrt: Wählen Sie ein Datum nach dem gesperrten Zeitraum",
    },
  },
  repeatingRows: {
    moveUp: "Nach oben: {{row}}",
    moveDown: "Nach unten: {{row}}",
    remove: "Entfernen: {{row}}",
    removed: "Entfernt: {{row}}",
    removedHint:
      "Entfernt: {{row}}. Die Schaltfläche „Wiederherstellen“ befindet sich unter den Zeilen.",
    restored: "Wiederhergestellt: {{row}}",
    restore: "Wiederherstellen",
    moved: "{{row}}: jetzt an Position {{place}}",
    groupMoved_one:
      "{{row}} und {{count}} Zeile darunter: jetzt an Position {{place}}",
    groupMoved_other:
      "{{row}} und {{count}} Zeilen darunter: jetzt an Position {{place}}",
    actions: "Aktionen: {{row}}",
    moveUpItem: "Nach oben",
    moveDownItem: "Nach unten",
    removeItem: "Entfernen",
    limit_one: "Höchstens {{count}} Zeile",
    limit_other: "Höchstens {{count}} Zeilen",
  },
  keyValue: {
    add: "Zeile hinzufügen",
    row: "Zeile {{index}}",
    key: "Schlüssel",
    value: "Wert",
    empty: "Noch keine Zeilen",
    duplicate: "Dieser Schlüssel existiert bereits",
    tooLong: "Der Wert ist zu lang",
  },
  saveBar: {
    label: "Formular speichern",
    clean: "Keine Änderungen",
    dirty: "Nicht gespeicherte Änderungen",
    saving: "Wird gespeichert…",
    save: "Speichern",
    discard: "Änderungen verwerfen",
    discardTitle: "Änderungen verwerfen?",
    discardDescription:
      "Alles, was Sie in diesem Formular geändert haben, geht verloren.",
    discardConfirm: "Änderungen verwerfen",
    discardCancel: "Zurück zum Formular",
  },
  shortcuts: {
    title: "Tastenkürzel",
    description:
      "Alle Tasten der Anwendung. Tasten für Tabelle und Karten funktionieren, wenn diese den Fokus haben.",
    off: "aus",
    or: "oder",
    characterKeys: "Anwendungsweite Tasten mit einem Zeichen, wie ?",
    characterKeysHint:
      "Deaktivieren Sie sie, wenn solche Tasten versehentlich auslösen, zum Beispiel bei der Spracheingabe. Die Hilfe bleibt in der Befehlspalette.",
    macNote:
      "Auf einem Mac-Notebook: Home ist Fn ←, End ist Fn →, PageUp ist Fn ↑, PageDown ist Fn ↓ und F2 ist Fn F2.",
    groups: {
      general: "Allgemein",
      dialogs: "Dialoge und Menüs",
      palette: "Befehlspalette",
      table: "Tabelle",
      cards: "Karten",
      cell: "Zelle bearbeiten",
      document: "Dokumentzeilen",
      text: "Textfeld",
      avatar: "Profilfoto",
      photo: "Foto zuschneiden",
      project: "Diese Anwendung",
    },
    items: {
      help: "Tastenkürzel anzeigen",
      palette: "Suche und Befehle öffnen",
      sidebar: "Menü ein- oder ausklappen",
      dialogClose: "Dialog oder Menü schließen",
      paletteMove: "Befehl auswählen",
      paletteRun: "Befehl ausführen",
      paletteClose: "Palette schließen",
      gridMove: "Zur Nachbarzelle wechseln",
      gridRowEdge: "Zum Anfang oder Ende der Zeile",
      gridEdge: "Zur ersten oder letzten Zelle der Tabelle",
      gridPage: "Eine Bildschirmseite nach oben oder unten",
      gridEnter: "In die Zelle wechseln",
      gridExit: "Zurück zur Zelle",
      cardsNext: "Nächste Karte",
      cardsPrevious: "Vorherige Karte",
      cellEdit: "Bearbeitung beginnen",
      cellSave: "Wert speichern",
      cellCancel: "Änderung verwerfen",
      documentTotals: "Zu den Summen des Dokuments",
      documentSearch: "In den Dokumentzeilen suchen",
      textBold: "Fett",
      textItalic: "Kursiv",
      textUndo: "Letzte Änderung rückgängig machen",
      textMentionMove: "Zu einer anderen Person in der Erwähnungsliste",
      textMentionChoose: "Ausgewählte Person erwähnen",
      textMentionClose: "Erwähnungsliste schließen",
      avatarMove: "Foto verschieben",
      avatarZoomIn: "Vergrößern",
      avatarZoomOut: "Verkleinern",
      photoFrameMove: "Rahmen verschieben",
      photoFrameResize: "Rahmengröße ändern",
      photoFrameWhole: "Ganzes Foto, ohne Rahmen",
      photoCornerCancel: "Erste Ecke verwerfen",
    },
    keys: {
      arrowUp: "Pfeil nach oben",
      arrowDown: "Pfeil nach unten",
      arrowLeft: "Pfeil nach links",
      arrowRight: "Pfeil nach rechts",
      plus: "Plus",
      minus: "Minus",
      question: "Fragezeichen",
    },
  },
  trash: {
    open: "Papierkorb",
    pageTitle: "Papierkorb: {{list}}",
    lead_one:
      "Gelöschte Datensätze bleiben hier {{count}} Tag, danach löscht der Server sie endgültig.",
    lead_other:
      "Gelöschte Datensätze bleiben hier {{count}} Tage, danach löscht der Server sie endgültig.",
    keptFor_one:
      "Aus dem Papierkorb lassen sie sich innerhalb von {{count}} Tag wiederherstellen.",
    keptFor_other:
      "Aus dem Papierkorb lassen sie sich innerhalb von {{count}} Tagen wiederherstellen.",
    listLabel: "Gelöschte Datensätze",
    empty: "Der Papierkorb ist leer",
    emptyHint:
      "Hier landen gelöschte Datensätze. Bis die Frist abläuft, lassen sie sich wiederherstellen.",
    unsupported:
      "Der Server dieser Anwendung führt keinen Papierkorb: Gelöschte Datensätze werden nicht aufbewahrt.",
    unnamed: "Datensatz {{id}}",
    deletedAt: "Gelöscht am {{date}}",
    deletedBy: "Gelöscht von: {{name}}",
    purgeAt: "Wird endgültig gelöscht am {{date}}",
    purgeSoon: "Wird bald endgültig gelöscht: {{date}}",
    restore: "Wiederherstellen",
    restoreFor: "Wiederherstellen: {{name}}",
    restored: "Wiederhergestellt: {{name}}",
    openRestored: "Öffnen",
    restoreGone:
      "Der Datensatz ist nicht mehr im Papierkorb: Er wurde wiederhergestellt oder die Frist ist abgelaufen",
    restoreConflict:
      "Wiederherstellen nicht möglich: Während der Datensatz im Papierkorb lag, hat ein anderer Datensatz seinen Platz eingenommen (gleicher Name oder Code, neues Dokument aus derselben Quelle)",
    shown: "{{shown}} von {{total}} angezeigt",
    more: "Mehr anzeigen",
    moved: "In den Papierkorb verschoben",
    undoFailed: "Datensatz konnte nicht zurückgeholt werden: {{reason}}",
    undoOtherCompany:
      "Der Datensatz wurde in einem anderen Unternehmen gelöscht: Wechseln Sie dorthin und stellen Sie ihn aus dem Papierkorb wieder her",
  },
  fileDrop: {
    dragHere: "Datei hierher ziehen oder auswählen",
    choose: "Datei auswählen",
    replace: "Andere auswählen",
    remove: "Entfernen",
    removeFile: "Datei {{name}} entfernen",
    wrongType: "Dieser Dateityp wird nicht unterstützt",
    tooLarge: "Die Datei ist zu groß, höchstens {{max}}",
    sizeKb: "{{value}} KB",
    sizeMb: "{{value}} MB",
  },
  importWizard: {
    steps: {
      file: "Datei",
      mapping: "Spalten",
      check: "Prüfung",
      preview: "Vorschau",
      report: "Bericht",
    },
    descriptions: {
      file: "Laden Sie eine Tabelle hoch. Die Spaltennamen kommen aus der ersten ausgefüllten Zeile. Steht über der Tabelle eine Überschrift, wählen Sie eine andere Zeile.",
      mapping: "Geben Sie für jede Spalte das Zielfeld an.",
      check: "Es wurde noch kein Datensatz geändert.",
      preview:
        "So sehen die ersten Datensätze aus. Es wurde noch kein Datensatz geändert.",
      report:
        "Der Import läuft auf dem Server. Sie können diese Seite schließen.",
    },
    file: {
      label: "Datei für den Import",
      hint: "Excel (.xlsx) oder CSV",
      reading: "Datei wird gelesen…",
      rows_one: "{{formatted}} Zeile",
      rows_other: "{{formatted}} Zeilen",
      sheet: "Blatt",
      headerRow: "Zeile mit Spaltennamen",
      headerRowItem: "Zeile {{row}}: {{cells}}",
      template: "Vorlage herunterladen",
      templateName: "vorlage",
      templateFailed:
        "Die Vorlage konnte nicht erstellt werden. Versuchen Sie es erneut.",
    },
    fileErrors: {
      required: "Wählen Sie eine Datei",
      too_large: "Die Datei ist zu groß",
      unsupported:
        "Nur .xlsx- und .csv-Dateien werden unterstützt. Speichern Sie eine .xls-Datei im Format .xlsx",
      unreadable:
        "Die Datei konnte nicht gelesen werden. Möglicherweise ist sie beschädigt oder mit einem Passwort geschützt",
      empty: "Die Datei enthält keine Daten",
      no_rows: "Die Datei enthält nur Spaltennamen, aber keine Datenzeilen",
      too_many_rows:
        "Zu viele Zeilen: höchstens {{max}} auf einmal. Teilen Sie die Datei auf",
      too_many_columns: "Zu viele Spalten: höchstens {{max}}",
      load_failed:
        "Das Modul zum Lesen von Dateien konnte nicht geladen werden. Prüfen Sie die Verbindung und versuchen Sie es erneut",
    },
    mapping: {
      noHeader: "Spalte {{index}}",
      sample: "Beispiel: {{value}}",
      field: "Feld für Spalte {{name}}",
      skip: "Nicht importieren",
      required: "{{label}} (Pflichtfeld)",
      repeated: "Dieses Feld ist bereits einer anderen Spalte zugeordnet",
      missing: "Ordnen Sie den Pflichtfeldern Spalten zu: {{fields}}",
      nothing: "Wählen Sie mindestens eine Spalte",
      duplicates:
        "Wenn ein Datensatz mit diesem Wert im Feld „{{field}}“ bereits existiert",
      skipDuplicate: "Zeile überspringen",
      updateDuplicate: "Datensatz aktualisieren",
      updateDenied:
        "Keine Berechtigung zum Ändern dieser Datensätze, daher werden Duplikate übersprungen.",
    },
    check: {
      create: "Neue Datensätze",
      update: "Aktualisieren",
      skip: "Überspringen",
      invalid: "Mit Fehlern",
      allGood: "Keine Fehler",
      invalidNote:
        "Zeilen mit Fehlern werden nicht importiert. Korrigieren Sie sie in der Datei oder fahren Sie ohne sie fort.",
      nothing:
        "Es gibt keine importierbaren Zeilen. Korrigieren Sie die Datei und laden Sie sie erneut hoch.",
      row: "Zeile {{row}}",
      more: "Weitere Zeilen mit Fehlern: {{count}}. Alle stehen in der Fehlerdatei.",
      download: "Fehlerdatei herunterladen",
      downloadName: "importfehler",
      downloadFailed:
        "Die Datei konnte nicht erstellt werden. Versuchen Sie es erneut.",
      errorColumn: "Fehler",
      sheet: "Fehler",
    },
    yes: "Ja",
    no: "Nein",
    actions: {
      create: "Neu",
      update: "Aktualisieren",
      skip: "Überspringen",
    },
    preview: {
      shown: "Die ersten {{shown}} von {{total}} Datensätzen",
      apply_one: "{{formatted}} Datensatz importieren",
      apply_other: "{{formatted}} Datensätze importieren",
    },
    report: {
      title: "Import: {{target}}",
      summary:
        "Erstellt: {{created}}, aktualisiert: {{updated}}, übersprungen: {{skipped}}",
      partial:
        "Erstellt: {{created}}, aktualisiert: {{updated}}, übersprungen: {{skipped}}. Fehlgeschlagen: {{failed}}",
      skippedInvalid: "Nicht importierte Zeilen mit Fehlern: {{count}}",
      finish: "Fertig",
    },
    errors: {
      required: "Pflichtfeld ist leer",
      invalid: "der Wert ist ungültig",
      duplicate: "dieser Wert existiert bereits",
      too_long: "der Wert ist zu lang",
      too_short: "der Wert ist zu kurz",
      too_large: "der Wert ist zu groß",
      too_small: "der Wert ist zu klein",
      forbidden: "keine Berechtigung, diesen Datensatz zu ändern",
      no_answer:
        "der Server hat zu dieser Zeile nicht geantwortet, versuchen Sie es erneut",
      ambiguous_number: "unklare Zahl: Tausender oder Nachkommastellen?",
      unknown: "Fehler {{code}}",
      withField: "{{field}}: {{message}}",
    },
  },
  exportDialog: {
    title: "Export: {{target}}",
    description: "Die Datei wird in den Downloads dieses Geräts gespeichert.",
    open: "Export",
    scope: "Was exportiert wird",
    scopeSelected_one: "Auswahl ({{formatted}} Datensatz)",
    scopeSelected_other: "Auswahl ({{formatted}} Datensätze)",
    scopeAll: "Alle Datensätze mit den aktuellen Filtern",
    format: "Dateiformat",
    xlsx: "Excel (.xlsx)",
    csv: "CSV (.csv)",
    columns: "Spalten",
    allColumns: "Alle Spalten",
    noColumns: "Wählen Sie mindestens eine Spalte",
    submit: "Exportieren",
    cancel: "Abbrechen",
    progress: "{{done}} von {{total}} Datensätzen gesammelt",
    preparing: "Datei wird vorbereitet…",
    tooMany:
      "Zu viele Datensätze: {{total}}. Eine Datei fasst höchstens {{max}}. Grenzen Sie den Filter ein.",
    nothing: "Keine Datensätze zum Exportieren",
    done_one: "{{formatted}} Datensatz exportiert",
    done_other: "{{formatted}} Datensätze exportiert",
    incomplete:
      "Der Server hat {{done}} von {{total}} Datensätzen geliefert, daher wurde die Datei nicht gespeichert. Versuchen Sie es erneut.",
    fileFailed:
      "Die Datei konnte nicht erstellt werden. Versuchen Sie es erneut.",
  },
} satisfies ErpUiTranslation<
  typeof ukLists &
    typeof ukRecords &
    typeof ukShortcuts &
    typeof ukTrash &
    typeof ukImport
>
