/**
 * Вподобання користувача без i18next (ADR-0093): схема й адреси (перелік — ADR-0109). Синхронізація з
 * сервером — у `lib/preferences`, який усе звідси реекспортує.
 */
import { z } from "zod"

import {
  DENSITIES,
  PALETTES,
  SIDEBARS,
  THEME_MODES,
} from "@/registry/lib/appearance-core"
import type { EndpointMap } from "@/registry/lib/endpoints"
import { LANGUAGES } from "@/registry/lib/i18n-core"

export const preferencesSchema = z.object({
  palette: z.enum(PALETTES),
  theme: z.enum(THEME_MODES),
  density: z.enum(DENSITIES),
  sidebar: z.enum(SIDEBARS),
  language: z.enum(LANGUAGES),
})
export type Preferences = z.infer<typeof preferencesSchema>

/**
 * Які з п'яти значень людина обрала сама (ADR-0123); решта — типове: палітра компанії, тема системи. Сервер зберігає
 * список і віддає його завжди, і порожнім. Немає списку (чи `null`) — сервер його ще не знає, і діє попередня
 * домовленість: п'ять значень без позначки, хто їх обрав. Назва, якої кіт не знає, решти відповіді не псує.
 */
const chosenAnswer = z.array(z.string()).nullish()

const PREFERENCES_NORM = "ADR-0123"

/** Адреси вподобань користувача (перелік — ADR-0109). */
export const PREFERENCES_ENDPOINTS = {
  get: {
    method: "GET",
    path: "/me/preferences",
    response: preferencesSchema.partial().extend({ chosen: chosenAnswer }),
    norm: PREFERENCES_NORM,
  },
  save: {
    method: "PUT",
    path: "/me/preferences",
    request: preferencesSchema.extend({
      chosen: z.array(preferencesSchema.keyof()).optional(),
    }),
    response: preferencesSchema.extend({ chosen: chosenAnswer }),
    norm: PREFERENCES_NORM,
  },
} as const satisfies EndpointMap
