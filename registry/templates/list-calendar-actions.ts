import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { useDataProvider, type RaRecord } from "@/registry/lib/ra-core"

import { useApiErrorMessage } from "@/registry/hooks/use-api-error-message"
import { announce } from "@/registry/lib/announce"
import { isApiError } from "@/registry/lib/api"
import {
  isSameMove,
  type CalendarEvent,
  type CalendarFields,
  type CalendarMove,
} from "@/registry/lib/calendar-events"
import { useFormat } from "@/registry/lib/format"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukCalendar } from "@/registry/lib/i18n-uk-calendar"

/**
 * Частина templates/list-calendar: перенесення події (UI08, ADR-0105). Ставиться разом із шаблоном.
 *
 * - Перенесення — `move` модуля чи зміна полів початку й кінця з версією запису (`update`, ADR-0002). Подія одразу
 *   на новому місці (`pending`), поки сервер не відповів; після успіху календар оновлюється з сервера (ключі
 *   ресурсу), скрінрідер чує «… перенесено на …».
 * - Відкат: 409 (подію змінив інший) і 404 (видалили) — подія повертається, повідомлення й оновлений календар;
 *   інша помилка, зокрема `move`, що кидає одразу, — подія повертається з причиною.
 * - Подія зайнята до своєї відповіді; фокус на події тримає сам календар (erp/calendar-focus).
 */

export interface CalendarMoveOptions<T extends RaRecord> {
  resource: string
  fields: CalendarFields
  titleOf: (record: T) => string
  move?: (record: T, move: CalendarMove) => Promise<unknown>
}

const NO_MOVES: ReadonlyMap<string, CalendarMove> = new Map()

/** Поля запису з новим місцем події. */
function moveData(
  fields: CalendarMoveOptions<RaRecord>["fields"],
  move: CalendarMove,
): Record<string, unknown> {
  return {
    [fields.start]: move.start,
    ...(fields.end ? { [fields.end]: move.end } : {}),
    ...(fields.allDay ? { [fields.allDay]: move.allDay } : {}),
  }
}

export function useCalendarMoves<T extends RaRecord>({
  resource,
  fields,
  titleOf,
  move,
}: CalendarMoveOptions<T>) {
  const t = useErpUiT(ukCalendar)
  const format = useFormat()
  const dataProvider = useDataProvider()
  const queryClient = useQueryClient()
  const errorMessage = useApiErrorMessage()
  const [pending, setPending] =
    React.useState<ReadonlyMap<string, CalendarMove>>(NO_MOVES)
  // Захист від другого перенесення тієї ж події до відповіді: стан рендера тут застарів би (подвійний Enter).
  const inFlight = React.useRef(new Set<string>())

  const setMove = (id: string, next: CalendarMove | undefined) => {
    setPending((current) => {
      const map = new Map(current)
      if (next) map.set(id, next)
      else map.delete(id)
      return map
    })
  }
  const send = (record: T, next: CalendarMove) =>
    move
      ? move(record, next)
      : dataProvider.update<T>(resource, {
          id: record.id,
          data: moveData(fields, next) as Partial<T>,
          previousData: record,
        })
  const whenText = (next: CalendarMove) =>
    next.allDay
      ? format.date(next.start, "long")
      : format.date(next.start, "dateTime")

  const moveEvent = async (
    record: T,
    current: Pick<CalendarEvent, "start" | "allDay">,
    next: CalendarMove,
  ) => {
    const id = String(record.id)
    if (inFlight.current.has(id) || isSameMove(current, next)) return
    const title = titleOf(record)
    inFlight.current.add(id)
    setMove(id, next)
    let isSaved = false
    try {
      // Через `then`: `move` модуля, що кидає одразу, теж повертає подію.
      await Promise.resolve().then(() => send(record, next))
      isSaved = true
      await queryClient.invalidateQueries({ queryKey: [resource] })
    } catch (error) {
      const status = isApiError(error) ? error.status : undefined
      if (status === 409 || status === 404) {
        toast.error(
          t(status === 409 ? "calendar.move.conflict" : "calendar.move.gone", {
            title,
          }),
        )
        await queryClient.invalidateQueries({ queryKey: [resource] })
      } else
        toast.error(
          t("calendar.move.failed", { title, message: errorMessage(error) }),
        )
    } finally {
      inFlight.current.delete(id)
      setMove(id, undefined)
    }
    if (isSaved)
      announce(t("calendar.move.moved", { title, when: whenText(next) }))
  }

  return { pending, moveEvent }
}
