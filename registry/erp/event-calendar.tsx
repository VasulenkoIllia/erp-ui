import * as React from "react"

import type { CalendarCreate } from "@/registry/erp/calendar-create"
import type { CalendarRenderLink } from "@/registry/erp/calendar-event"
import type { CalendarViewsProps } from "@/registry/erp/calendar-views"
import { ErrorBoundary, ReloadPageAction } from "@/registry/erp/error-boundary"
import {
  SectionSkeleton,
  useLoadingAnnouncement,
} from "@/registry/erp/page-state"
import { remPx, useElementSize } from "@/registry/hooks/use-element-size"
import {
  CALENDAR_VIEWS,
  personColor,
  type CalendarEvent,
  type CalendarMove,
  type CalendarPerson,
  type CalendarRange,
  type CalendarView,
} from "@/registry/lib/calendar-events"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukCalendar } from "@/registry/lib/i18n-uk-calendar"
import { isChunkLoadError, lazyWithPreload } from "@/registry/lib/lazy"
import { useUserTimeZone } from "@/registry/lib/user-timezone"
import { cn } from "@/registry/lib/utils"
import { Alert, AlertDescription } from "@/registry/ui/alert"
import { Button } from "@/registry/ui/button"

/**
 * Календар подій (SPEC §13 UI08, §8.1, §9, §10; ADR-0105): місяць, тиждень, день і список тижня на FullCalendar 7,
 * колір на людину, перетягування й «Перенести…». Без даних і без ra-core: події дає templates/list-calendar чи свій
 * сервер проекту.
 *
 *   <EventCalendar label="Наради" events={events} people={team} onRangeChange={setRange} onMove={move} />
 *
 * - FullCalendar — лінивий чанк (`erp/calendar-views`): його вантажить перший показ календаря, `preloadEventCalendar()`
 *   — заздалегідь. Поки вантажиться — скелетон; збій — повідомлення з повтором (і «Оновити сторінку» після деплою).
 * - Вужче за `CALENDAR_NARROW_REM` контейнера (телефон) — список і день, на старті список; ширше — місяць, тиждень,
 *   день і список, на старті місяць. Вибраний вид живе, поки календар на сторінці (ADR-0105: нічого не пам'ятає).
 * - `onRangeChange` — видимий період після кожного переходу: власник вантажить події за ним.
 * - Колір — номер кольору графіків теми за місцем людини в `people`; над календарем легенда «колір: людина», на
 *   події — ініціали чи ім'я (колір не єдина ознака).
 * - Перенесення: мишею (перетягнути подію цілком) і з клавіатури (меню події → «Перенести…»). Подія з `moveReason`
 *   не тягнеться, у меню — причина. Без `onMove` — лише перегляд: у меню «Відкрити», без адреси меню немає.
 * - Створення (`onCreate`, ADR-0122): клік по порожньому дню чи годині й кнопка в панелі дають день і час у поясі
 *   календаря; форму відкриває власник. Фокус тоді на кнопці: її й дайте формі для повернення (`finalFocus`). Без права —
 *   `createDenied`: кнопка з причиною, клік нічого не робить.
 */

export type { CalendarRenderLink }

/** Ширина контейнера, rem, вужче за яку — список і день (телефон). */
export const CALENDAR_NARROW_REM = 40
const NARROW_VIEWS: readonly CalendarView[] = ["agenda", "day"]
const NO_PEOPLE: readonly CalendarPerson[] = []
/** Кольори легенди тими самими токенами, що й події (`--chart-N`). */
const LEGEND_COLORS = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-chart-3",
  "bg-chart-4",
  "bg-chart-5",
] as const

const LazyCalendarViews = lazyWithPreload<CalendarViewsProps>(() =>
  import("./calendar-views").then((module) => module.default),
)

/** Почати вантажити FullCalendar заздалегідь (наведення на перемикач подань, вільний час браузера). */
export const preloadEventCalendar = LazyCalendarViews.preload

export interface EventCalendarProps extends CalendarCreate {
  /** Назва області календаря для скрінрідера: «Наради». */
  label: string
  events: readonly CalendarEvent[]
  /** Люди з кольорами, порядок — порядок кольорів і легенди; стабільний між рендерами. */
  people?: readonly CalendarPerson[]
  /** Видимий період змінився (перший показ, перехід, інший вид); стабільна функція. */
  onRangeChange: (range: CalendarRange) => void
  /** Нове місце події (кидок чи «Перенести…»), вид події (весь день чи з часом) той самий; без нього — лише перегляд. */
  onMove?: (event: CalendarEvent, move: CalendarMove) => void
  /** «Відкрити» в меню події для роутера: `(href) => <Link to={href} />`; без нього — `<a href>`. */
  renderLink?: CalendarRenderLink
  /** Над сіткою: помилка оновлення, «Показано N з M». */
  status?: React.ReactNode
  /** Замість сітки (панель періоду лишається): скелетон першого завантаження, помилка з повтором. */
  state?: React.ReactNode
  /** Дані оновлюються: `aria-busy` на сітці. */
  busy?: boolean
  /** Пояс показу; за замовчуванням — пояс користувача з профілю. */
  timeZone?: string
  className?: string
}

export function EventCalendar({
  people = NO_PEOPLE,
  busy = false,
  className,
  ...props
}: EventCalendarProps) {
  const container = React.useRef<HTMLDivElement>(null)
  const width = useElementSize(container, "width")
  const userTimeZone = useUserTimeZone()
  const narrow = width !== null && width / remPx() < CALENDAR_NARROW_REM
  const views = narrow ? NARROW_VIEWS : CALENDAR_VIEWS
  const [chosen, setChosen] = React.useState<CalendarView>()
  const view =
    chosen && views.includes(chosen) ? chosen : (views[0] ?? "agenda")
  return (
    <div
      ref={container}
      data-slot="calendar"
      className={cn("min-w-0 space-y-3", className)}
    >
      <CalendarLegend people={people} />
      {width === null ? (
        <SectionSkeleton rows={6} />
      ) : (
        <ErrorBoundary
          fallback={(retry, error) => (
            <CalendarFailed retry={retry} error={error} />
          )}
        >
          <React.Suspense fallback={<CalendarLoading />}>
            <LazyCalendarViews
              {...props}
              people={people}
              busy={busy}
              view={view}
              views={views}
              onViewChange={setChosen}
              timeZone={props.timeZone ?? userTimeZone}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}
    </div>
  )
}

/** Легенда: кольори людей з іменами; без людей її немає. */
function CalendarLegend({ people }: { people: readonly CalendarPerson[] }) {
  const t = useErpUiT(ukCalendar)
  if (!people.length) return null
  return (
    <ul
      aria-label={t("calendar.legend")}
      data-slot="calendar-legend"
      className="flex flex-wrap gap-x-4 gap-y-1 text-sm"
    >
      {people.map((person) => (
        <li key={person.id} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className={cn(
              "size-3 shrink-0 rounded-full",
              LEGEND_COLORS[(personColor(people, person.id) ?? 1) - 1],
            )}
          />
          {person.name}
        </li>
      ))}
    </ul>
  )
}

function CalendarLoading() {
  const t = useErpUiT(ukCalendar)
  useLoadingAnnouncement(t("calendar.loading"))
  return <SectionSkeleton rows={6} />
}

function CalendarFailed({
  retry,
  error,
}: {
  retry: () => void
  error: unknown
}) {
  const t = useErpUiT(ukCalendar)
  return (
    <Alert role="alert" data-slot="calendar-failed">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        <span>{t("calendar.failed")}</span>
        <span className="flex flex-wrap gap-2">
          {isChunkLoadError(error) ? (
            <ReloadPageAction size="sm" variant="outline" />
          ) : null}
          <Button type="button" size="sm" variant="outline" onClick={retry}>
            {t("pageState.error.retry")}
          </Button>
        </span>
      </AlertDescription>
    </Alert>
  )
}
