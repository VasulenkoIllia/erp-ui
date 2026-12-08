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

const PREFERENCES_NORM = "ADR-0003"

/** Адреси вподобань користувача (перелік — ADR-0109). */
export const PREFERENCES_ENDPOINTS = {
  get: {
    method: "GET",
    path: "/me/preferences",
    response: preferencesSchema.partial(),
    norm: PREFERENCES_NORM,
  },
  save: {
    method: "PUT",
    path: "/me/preferences",
    request: preferencesSchema,
    response: preferencesSchema,
    norm: PREFERENCES_NORM,
  },
} as const satisfies EndpointMap
