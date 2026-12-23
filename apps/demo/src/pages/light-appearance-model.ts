import { useCallback, useEffect, useState } from "react"

import type { Palette } from "@/registry/lib/appearance"
import type { RequestFailure } from "@/registry/lib/request-failure"
import { useDemoTranslation } from "@/i18n"
import { ukLightAppearancePage } from "@/i18n/pages"

export const useLightAppearanceT = () =>
  useDemoTranslation([ukLightAppearancePage], {
    keyPrefix: "lightAppearancePage",
  }).t

/**
 * Демо-сервер проекту (ADR-0121): палітра переживає перезавантаження сторінки, як на справжньому сервері. Пам'ять
 * браузера самого кіта — окремий ключ (`PROJECT_PALETTE_STORAGE_KEY`).
 */
const SERVER_KEY = "erp-ui:demo-light-server-palette"
const SERVER_DELAY_MS = 600

const wait = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, SERVER_DELAY_MS)
  })

/** Як «сервер» відповідає на «Зберегти для всіх». */
export const SAVE_MODES = ["works", "offline", "message"] as const
export type SaveMode = (typeof SAVE_MODES)[number]

/** Палітра зі «сервера»: `undefined` — ще вантажиться, `null` — адміністратор її не обирав. */
export function useServerPalette(mode: SaveMode, limitText: string) {
  const [palette, setPalette] = useState<string | null>()
  useEffect(() => {
    let active = true
    void wait().then(() => {
      if (active) setPalette(localStorage.getItem(SERVER_KEY))
    })
    return () => {
      active = false
    }
  }, [])
  const save = useCallback(
    async (next: Palette): Promise<RequestFailure | undefined> => {
      await wait()
      // Збій мережі — як у `fetch`: кинута `TypeError`.
      if (mode === "offline") throw new TypeError("Failed to fetch")
      if (mode === "message") return { kind: "message", message: limitText }
      localStorage.setItem(SERVER_KEY, next)
      setPalette(next)
      return undefined
    },
    [mode, limitText],
  )
  return { palette, save }
}
