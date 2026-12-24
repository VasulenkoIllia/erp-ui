import { useDemoTranslation } from "@/i18n"
import { ukCursorsPage } from "@/i18n/pages"

/** Курсор, який людина бачить над зразком сторінки «Курсори». */
export type CursorKind =
  "pointer" | "default" | "not-allowed" | "text" | "grab" | "col-resize"

/**
 * Позначка зразка: e2e наводить на середину елемента з `data-cursor` і звіряє курсор елемента під
 * вказівником (`cursors.spec.ts`).
 */
export const sample = (cursor: CursorKind) => ({ "data-cursor": cursor })

export const useCursorsT = () =>
  useDemoTranslation([ukCursorsPage], { keyPrefix: "cursorsPage" }).t
