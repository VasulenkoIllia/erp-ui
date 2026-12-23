/**
 * Board strings in English (UI07, ADR-0100, ADR-0103). Ukrainian — lib/i18n-uk-board.
 */
import type { ErpUiTranslation } from "@/registry/lib/i18n-uk"
import type { ukBoard } from "@/registry/lib/i18n-uk-board"

export const enBoard = {
  board: {
    cards_one: "{{value}} card",
    cards_other: "{{value}} cards",
    collapse: "Collapse the “{{column}}” column",
    expand_one: "{{column}}, {{value}} card, expand the column",
    expand_other: "{{column}}, {{value}} cards, expand the column",
    column: "Column",
    columnOption: "{{column}}: {{value}}",
    cell: "{{column}}, {{lane}}",
    otherLane: "Other",
    noCards: "No cards",
    loadMore: "Show more",
    shown: "Showing {{shown}} of {{total}}",
    limit: "Showing {{shown}} of {{total}}. Narrow the filter to see the rest.",
    columnFailed: "Couldn't load the “{{column}}” column",
    retry: "Try again",
    quickCreate: {
      open: "Add a card",
      openIn: "Add a card to the “{{column}}” column",
      label: "Name",
      submit: "Add",
      cancel: "Cancel",
      created: "Created “{{name}}” in the “{{column}}” column",
      failed: "Couldn't create the card: {{message}}",
    },
    nameFailed: "Couldn't save “{{name}}”: {{message}}",
    columns: {
      add: "Add a column",
      addLabel: "New column name",
      added: "Added the “{{column}}” column",
      empty: "No columns yet",
      menu: "Actions for the “{{column}}” column",
      rename: "Rename",
      renameLabel: "New name of the “{{column}}” column",
      renamed: "The column is now called “{{column}}”",
      save: "Save",
      moveLeft: "Move left",
      moveRight: "Move right",
      moved: "The “{{column}}” column is now {{place}} of {{total}}",
      moveFailed: "Couldn't move the “{{column}}” column: {{message}}",
      delete: "Delete the column",
      lastReason: "The last column can't be deleted",
      deleteTitle: "Delete the “{{column}}” column?",
      deleteDescription: "All its cards will move to the column you choose.",
      deleteCount: "Cards on the board now: {{value}}.",
      deleteTo: "Move the cards to",
      deleteToChoose: "Choose a column",
      deleteToGone: "The chosen column no longer exists. Choose another one",
      deleted:
        "The “{{column}}” column is deleted, its cards are now in “{{target}}”",
    },
    card: {
      actions: "Actions: {{label}}",
      moveTo: "Move to…",
      moved: "“{{label}}” is now in the “{{column}}” column",
      moveFailed: "Couldn't move “{{label}}”: {{message}}",
      conflict:
        "Someone else has just changed “{{label}}”, so it went back to its place. The board is up to date, try again.",
      lockedBy: "{{name}} is editing",
      lockedReason: "{{name}} is editing this card",
      noRight: "You can't move cards",
    },
    conflict: {
      title: "Someone else changed this card",
      description:
        "While you were moving “{{label}}”, it was saved differently. Compare and choose what to keep.",
      mine: "You were moving",
      theirs: "Saved now",
      overwrite: "Move to “{{column}}”",
      reload: "Keep as is",
      version: "Version",
    },
    bulk: {
      moved_one: "Moved {{count}} card to “{{column}}”",
      moved_other: "Moved {{count}} cards to “{{column}}”",
      partial:
        "Moved {{done}} of {{total}} to “{{column}}”. The rest stayed in place. “{{label}}”: {{message}}",
      none: "No cards were moved. “{{label}}”: {{message}}",
      changed: "someone else has just changed this card",
      allMode:
        "You can move only cards selected on the board, not all that match the filter",
    },
  },
} satisfies ErpUiTranslation<typeof ukBoard>
