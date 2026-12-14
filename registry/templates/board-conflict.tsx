import * as React from "react"
import type { RaRecord } from "@/registry/lib/ra-core"

import {
  ConflictDialog,
  type ConflictField,
} from "@/registry/erp/conflict-dialog"
import { isApiError } from "@/registry/lib/api"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukBoard } from "@/registry/lib/i18n-uk-board"

/**
 * Частина templates/board: порівняння на 409 одного перенесення (ADR-0116). Дошка з опцією `compare` показує, що
 * людина хотіла (картка з новою колонкою) і що збережено зараз (`current` з відповіді сервера), з кнопками
 * «Перемістити в «…»» (те саме перенесення з новою версією) і «Залишити як є». Картка тим часом уже повернулась,
 * дошка оновлена. Ставиться разом із шаблоном.
 */

export interface BoardConflictState<T extends RaRecord> {
  /** Картка з колонкою, куди її переносили. */
  wanted: T
  /** Запис, збережений зараз (`current` відповіді 409). */
  current: T
  /** Колонка, куди переносили. */
  to: string
  /** Значення з питання `prepareMove` (ADR-0117): «Перемістити в «…»» шле їх знову. */
  values?: Partial<T>
}

/**
 * Запис із відповіді 409 `conflict` (`current`, ADR-0002) для картки `record`: той самий `id`, числова `version` і
 * значення поля колонки рядком. Інакше (інший код 409, чужий чи неповний запис) — `undefined`: дошка показує
 * повідомлення, а не порівняння, і «Перемістити в…» не шле чужої версії.
 */
export function conflictCurrent<T extends RaRecord>(
  error: unknown,
  record: T,
  field: string,
): T | undefined {
  if (!isApiError(error) || error.code !== "conflict") return undefined
  const current: unknown = error.current
  if (typeof current !== "object" || current === null) return undefined
  const fields = current as Record<string, unknown>
  const isSameRecord =
    (typeof fields.id === "string" || typeof fields.id === "number") &&
    String(fields.id) === String(record.id)
  return isSameRecord &&
    typeof fields.version === "number" &&
    typeof fields[field] === "string"
    ? (current as T)
    : undefined
}

/** Стан діалогу порівняння дошки: відкрити конфлікт (`false` — діалог уже зайнятий іншим) і закрити. */
export interface BoardConflictApi<T extends RaRecord> {
  state: BoardConflictState<T> | null
  open: (conflict: BoardConflictState<T>) => boolean
  close: () => void
}

export function useBoardConflict<T extends RaRecord>(): BoardConflictApi<T> {
  const [state, setState] = React.useState<BoardConflictState<T> | null>(null)
  // Відповідь 409 приходить поза рендером: стан у замиканні вже застарів би, тож зайнятість — у ref.
  const isOpen = React.useRef(false)
  const open = React.useCallback((conflict: BoardConflictState<T>) => {
    if (isOpen.current) return false
    isOpen.current = true
    setState(conflict)
    return true
  }, [])
  const close = React.useCallback(() => {
    isOpen.current = false
    setState(null)
  }, [])
  return { state, open, close }
}

export function BoardConflict<T extends RaRecord>({
  conflict,
  cardLabel,
  columnLabel,
  compare,
  finalFocus,
  onOverwrite,
  onClose,
}: {
  conflict: BoardConflictState<T> | null
  cardLabel: (record: T) => string
  columnLabel: (column: string) => string
  /** Рядки порівняння словами модуля: поля, що відрізняються. */
  compare: (wanted: T, current: T) => ConflictField[]
  /** Куди повернути фокус, коли діалог закрився: картка на її місці чи в колонці, куди її переносять; `null` — нікуди. */
  finalFocus: (
    conflict: BoardConflictState<T>,
    isOverwrite: boolean,
  ) => HTMLElement | null
  onOverwrite: (conflict: BoardConflictState<T>) => void
  onClose: (conflict: BoardConflictState<T>) => void
}) {
  const t = useErpUiT(ukBoard)
  // Під час закриття діалог ще видно: таблиця й кнопка — останнього конфлікту.
  const [shown, setShown] = React.useState(conflict)
  const [isOverwrite, setOverwrite] = React.useState(false)
  if (conflict && conflict !== shown) {
    setShown(conflict)
    setOverwrite(false)
  }
  if (!shown) return null
  const compared = compare(shown.wanted, shown.current)
  const label = cardLabel(shown.current)
  return (
    <ConflictDialog
      open={conflict !== null}
      // Поки діалог відкритий, дошка фокус не забирає: картку, що лишилась на місці, фокусує він сам.
      finalFocus={() => finalFocus(shown, isOverwrite) ?? false}
      onOpenChange={(open) => {
        if (!open) onClose(shown)
      }}
      fields={
        compared.length
          ? compared
          : [
              {
                key: "version",
                label: t("board.conflict.version"),
                mine: shown.wanted.version as React.ReactNode,
                theirs: shown.current.version as React.ReactNode,
              },
            ]
      }
      labels={{
        title: t("board.conflict.title"),
        description: t("board.conflict.description", { label }),
        mine: t("board.conflict.mine"),
        theirs: t("board.conflict.theirs"),
        overwrite: t("board.conflict.overwrite", {
          column: columnLabel(shown.to),
        }),
        reload: t("board.conflict.reload"),
      }}
      onOverwrite={() => {
        setOverwrite(true)
        onOverwrite(shown)
      }}
      onReload={() => {
        onClose(shown)
      }}
    />
  )
}
