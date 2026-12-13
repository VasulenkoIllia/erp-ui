import { useCallback, useRef, type MouseEvent } from "react"

import type { PaletteAction } from "@/hooks/use-palette-actions"
import { useRecordAccess } from "@/hooks/use-record-access"
import { ACTION_ICONS } from "@/lib/icons"

/**
 * Та сама дія в палітрі команд (ADR-0044): права й причина ті самі, що в кнопки. Поки права невідомі,
 * дії немає, як і кнопки.
 */
export function useAccessPaletteAction({
  id,
  resource,
  action,
  icon,
  label,
  deniedReason,
  record,
  lockReason,
  onSelect,
}: {
  id: string
  resource: string
  action: "create" | "update"
  icon: keyof typeof ACTION_ICONS
  label: string
  deniedReason: string
  record?: unknown
  lockReason?: string | undefined
  onSelect: () => void
}): PaletteAction | null {
  const { canAccess, isPending, recordReason } = useRecordAccess({
    resource,
    action,
    record,
  })
  if (isPending) return null
  return {
    id,
    label,
    icon: ACTION_ICONS[icon],
    deniedReason: canAccess ? lockReason : (recordReason ?? deniedReason),
    onSelect,
  }
}

/**
 * Кнопка, що відкрила діалог форми: туди повертається фокус після закриття (`finalFocus`). Сам діалог
 * бере елемент у фокусі під час відкриття, а Safari кнопку кліком не фокусує.
 */
export function useOpener() {
  const ref = useRef<HTMLElement | null>(null)
  // Стабільна: її беруть колонки списку (кнопка в рядку), а новий масив колонок перебудовує таблицю.
  const remember = useCallback((event: MouseEvent<HTMLElement>) => {
    ref.current = event.currentTarget
  }, [])
  return { ref, remember }
}
