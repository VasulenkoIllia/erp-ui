/**
 * Палітра проекту в React (ADR-0121): застосувати палітру, яку адміністратор обрав для всіх, і знати, чи людина
 * обрала собі свою. Без ra-core й react-query: палітру дає проект зі свого сервера.
 */
import * as React from "react"

import {
  getChosenAppearance,
  getChosenKept,
  getProjectPalette,
  resetAppearance,
  setProjectPalette,
  subscribeAppearance,
  type Palette,
} from "@/registry/lib/appearance"

/**
 * Застосувати палітру проекту для всіх, хто не обрав собі іншу; один раз у корені застосунку:
 *
 *   useProjectPalette(settings ? (settings.palette ?? null) : undefined)
 *
 * `undefined` — налаштування ще вантажаться: діє палітра, яку браузер запам'ятав минулого разу. `null` —
 * адміністратор палітри не обирав: діє типова (`initAppearance`), а запам'ятоване забувається.
 */
export function useProjectPalette(palette: string | null | undefined): void {
  React.useEffect(() => {
    if (palette !== undefined) setProjectPalette(palette)
  }, [palette])
}

export interface PaletteChoice {
  /** Палітра, яку бачить кожен, хто не обрав собі свою. */
  project: Palette
  /** Палітра, яку людина обрала собі; `null` — у неї палітра проекту. */
  own: Palette | null
  /** Забути свою палітру: «Як у проекті». */
  resetOwn: () => void
  /**
   * Сервер вподобань кіта (`syncPreferences`) запам'ятає, що своєї палітри більше немає (`chosen`, ADR-0123). `false` —
   * він цього не вміє чи ще не відповів: `resetOwn` діяв би до наступного входу. Своє сховище проекту кіт не знає.
   */
  isResetKept: boolean
}

const ownPalette = () => getChosenAppearance().palette ?? null
const resetOwn = () => {
  resetAppearance("palette")
}

/** Палітра проекту й власна палітра людини; перемальовує компонент при зміні будь-якої. */
export function usePaletteChoice(): PaletteChoice {
  const project = React.useSyncExternalStore(
    subscribeAppearance,
    getProjectPalette,
    getProjectPalette,
  )
  const own = React.useSyncExternalStore(
    subscribeAppearance,
    ownPalette,
    ownPalette,
  )
  const isResetKept = React.useSyncExternalStore(
    subscribeAppearance,
    getChosenKept,
    getChosenKept,
  )
  return { project, own, resetOwn, isResetKept }
}
