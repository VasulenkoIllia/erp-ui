import * as React from "react"
import type { DateClickInfo, ViewApi } from "@fullcalendar/react"
import { PlusIcon } from "lucide-react"

import { DeniedAction } from "@/registry/erp/denied-action"
import {
  clickedSlot,
  periodSlot,
  type CalendarSlot,
} from "@/registry/lib/calendar-events"
import { todayIn, type DateRange } from "@/registry/lib/dates"
import { useFormat } from "@/registry/lib/format"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukCalendar } from "@/registry/lib/i18n-uk-calendar"
import { Button } from "@/registry/ui/button"

/**
 * Частина erp/event-calendar (лінивий чанк): створення події з порожнього місця (ADR-0122). Ставиться разом з
 * erp/event-calendar.
 *
 * - Клік по порожньому дню місяця, по рядку «весь день» чи по годині тижня й дня → `onCreate` з цим місцем; форму
 *   відкриває власник. Клік по події, числу дня й «ще N» робить своє, як і раніше; клік повз відкритий список «ще N»
 *   лише закриває його.
 * - Без миші — кнопка в панелі: сьогодні, якщо воно в періоді, інакше перший день періоду; дату видно в назві кнопки
 *   для скрінрідера. Щоб вибрати інший день, його відкривають числом дня.
 * - На мить `onCreate` фокус — на кнопці, і після кліку мишею: туди форма й повертає його після закриття (WCAG 2.4.3).
 */

/** Дії створення, спільні для erp/event-calendar і його чанка. */
export interface CalendarCreate {
  /** Створити подію на цьому місці: відкрити форму з датою й часом. Без нього створення немає. */
  onCreate?: (slot: CalendarSlot) => void
  /** Підпис кнопки: «Нова нарада»; за замовчуванням — «Створити». */
  createLabel?: string
  /** Чому створити не можна: кнопка неактивна з причиною, клік по дню нічого не робить (SPEC §8.4). */
  createDenied?: string
}

/** Дні видимого періоду (місяць без сусідніх днів сітки) у поясі календаря, включно. */
export function periodOf(
  view: Pick<ViewApi, "currentStart" | "currentEnd">,
  timeZone: string | undefined,
): DateRange {
  return {
    from: todayIn(timeZone, view.currentStart),
    to: todayIn(timeZone, new Date(view.currentEnd.getTime() - 1)),
  }
}

/** Відкритий список «ще N» FullCalendar: вікно з датою, стоїть поза сіткою. */
const MORE_LIST = '[role="dialog"][data-date]'

/** Кнопка панелі й обробник кліку по порожньому місцю; `dateClick` — стабільна функція (сітка — `memo`). */
export function useCalendarCreate(
  { onCreate, createLabel, createDenied }: CalendarCreate,
  period: DateRange | undefined,
  timeZone: string | undefined,
) {
  const t = useErpUiT(ukCalendar)
  const format = useFormat()
  const button = React.useRef<HTMLButtonElement>(null)
  const canCreate = onCreate !== undefined && createDenied === undefined
  const latest = React.useRef({ onCreate, timeZone })
  React.useLayoutEffect(() => {
    latest.current = { onCreate, timeZone }
  })
  const create = React.useCallback((slot: CalendarSlot) => {
    // І для кнопки: Safari не ставить на неї фокус від кліку.
    button.current?.focus({ preventScroll: true })
    latest.current.onCreate?.(slot)
  }, [])
  // FullCalendar закриває список «ще N» кліком повз нього й тим самим кліком дає `dateClick`.
  const closesList = React.useRef(false)
  const dateClick = React.useCallback(
    (info: DateClickInfo) => {
      if (closesList.current) return
      create(
        clickedSlot(info, {
          isMonth: info.view.type.startsWith("dayGrid"),
          timeZone: latest.current.timeZone,
        }),
      )
    },
    [create],
  )
  const text = createLabel ?? t("calendar.create.action")
  const slot = period && periodSlot(period, todayIn(timeZone))
  return {
    canCreate,
    dateClick: canCreate ? dateClick : undefined,
    /** Обробник сітки: до того, як FullCalendar закриє список. */
    onPointerDownCapture: (event: React.PointerEvent<HTMLElement>) => {
      const page = event.currentTarget.ownerDocument
      closesList.current = page.querySelector(MORE_LIST) !== null
    },
    action:
      createDenied !== undefined ? (
        <DeniedAction reason={createDenied}>
          <PlusIcon aria-hidden />
          {text}
        </DeniedAction>
      ) : canCreate && slot ? (
        <Button
          ref={button}
          variant="outline"
          aria-label={t("calendar.create.on", {
            action: text,
            date: format.date(slot.date, "long"),
          })}
          onClick={() => {
            create(slot)
          }}
        >
          <PlusIcon aria-hidden />
          {text}
        </Button>
      ) : null,
  }
}
