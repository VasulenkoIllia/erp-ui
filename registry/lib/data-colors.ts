import { z } from "zod"

/**
 * Кольори з даних (ADR-0118): колір послуги, пріоритету, мітки — назва з набору кіта, а не код кольору. Набір
 * однаковий у всіх палітрах і перевірений на контраст у світлій і темній темі (`design/palette-tokens.json`,
 * `dataColors`): кружечок ≥ 3:1, текст мітки ≥ 4.5:1. Свої коди кольорів проект переводить на назви сам.
 * Порядок — як у виборі кольору.
 */
export const DATA_COLORS = [
  "gray",
  "brown",
  "orange",
  "yellow",
  "green",
  "teal",
  "blue",
  "purple",
  "pink",
  "red",
] as const

export type DataColor = (typeof DATA_COLORS)[number]

/** Поле кольору в схемі запису: `color: dataColorSchema`. */
export const dataColorSchema = z.enum(DATA_COLORS)

export function isDataColor(value: unknown): value is DataColor {
  return (DATA_COLORS as readonly unknown[]).includes(value)
}
