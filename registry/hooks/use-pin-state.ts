import * as React from "react"

import { announce } from "@/registry/lib/announce"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukLists } from "@/registry/lib/i18n-uk-lists"

/**
 * Стан кнопки закріплення (ADR-0024, ADR-0120): поки запит іде — вибраний стан, повторне натискання нічого не робить,
 * після відповіді — оголошення для скрінрідера. Без ra-core: запит дає `hooks/use-pin` (шар даних кіта) чи
 * `erp/pin-button` (свій сервер проекту).
 */
export interface PinApi {
  pinned: boolean
  isPending: boolean
  /** Закріпити чи відкріпити; `true` — зміну збережено. */
  toggle: () => Promise<boolean>
}

interface PinState {
  /** Вибраний стан, поки запис його ще не показує. */
  target: boolean | null
  isPending: boolean
  /** З чим вибирали (`version`): нова версія запису — вибраний стан більше не потрібен. */
  base: unknown
}

const IDLE: PinState = { target: null, isPending: false, base: null }

export function usePinState({
  saved,
  version,
  name,
  save,
  onSaved,
}: {
  /** Що зберіг сервер. */
  saved: boolean
  /** Змінюється, коли запис перечитали. */
  version: unknown
  /** Назва запису для оголошення: «ТОВ «Ромашка» закріплено вгорі списку». */
  name: string
  /** Запит; `false` — не збережено (причину вже показано). */
  save: (pinned: boolean) => Promise<boolean>
  /** Збережено: перечитати дані. */
  onSaved?: () => Promise<unknown>
}): PinApi {
  const t = useErpUiT(ukLists)
  const [state, setState] = React.useState<PinState>(IDLE)
  // Подвійний клік до наступного рендеру: стан ще не встиг змінитись.
  const inFlight = React.useRef(false)
  if (!state.isPending && state.target !== null && version !== state.base)
    setState(IDLE)

  const toggle = async () => {
    if (inFlight.current) return false
    inFlight.current = true
    const next = !(state.target ?? saved)
    setState({ target: next, isPending: true, base: version })
    let done = false
    try {
      done = await save(next)
    } finally {
      // І коли `save` кинула помилку: інакше кнопка лишилась би зайнятою назавжди.
      inFlight.current = false
      if (!done) setState(IDLE)
    }
    if (!done) return false
    announce(t(next ? "pins.pinned" : "pins.unpinned", { name }))
    // Рядок міг уже перемонтуватись на новому місці: тоді стан не потрібен, і React це пропустить.
    setState({ target: next, isPending: false, base: version })
    await onSaved?.()
    return true
  }

  return {
    pinned: state.target ?? saved,
    isPending: state.isPending,
    toggle,
  }
}
