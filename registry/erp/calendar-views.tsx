import * as React from "react"
import {
  useCalendarController,
  type DatesSetInfo,
  type DateSpanApi,
  type EventClickInfo,
  type EventDisplayInfo,
  type EventDropInfo,
  type EventInput,
  type LocaleInput,
  type MountInfo,
} from "@fullcalendar/react"
import dayGridPlugin from "@fullcalendar/react/daygrid"
import interactionPlugin from "@fullcalendar/react/interaction"
import listPlugin from "@fullcalendar/react/list"
import timeGridPlugin from "@fullcalendar/react/timegrid"
import { XIcon } from "lucide-react"

import {
  periodOf,
  useCalendarCreate,
  type CalendarCreate,
} from "@/registry/erp/calendar-create"
import {
  CalendarEventContent,
  CalendarEventMenu,
  EVENT_PROP,
  eventOf,
  isSafeHref,
  type CalendarRenderLink,
} from "@/registry/erp/calendar-event"
import {
  eventElementOf,
  useKeepEventFocus,
} from "@/registry/erp/calendar-focus"
import { CalendarMoveDialog } from "@/registry/erp/calendar-move-dialog"
import { CalendarSkin } from "@/registry/erp/calendar-skin"
import { CalendarToolbar } from "@/registry/erp/calendar-toolbar"
import {
  personColor,
  type CalendarEvent,
  type CalendarMove,
  type CalendarPerson,
  type CalendarRange,
  type CalendarView,
} from "@/registry/lib/calendar-events"
import { isCalendarDate, todayIn, type DateRange } from "@/registry/lib/dates"
import { useFormat } from "@/registry/lib/format"
import { useErpUiT, useLanguage, type Language } from "@/registry/lib/i18n"
import { ukCalendar } from "@/registry/lib/i18n-uk-calendar"

/**
 * Частина erp/event-calendar — лінивий чанк з FullCalendar 7 (UI08, ADR-0105): види, панель, події, перетягування, меню
 * й «Перенести…». Ставиться разом з erp/event-calendar; напряму його не підключають.
 *
 * - Види: місяць (`dayGridMonth`), тиждень і день (`timeGridWeek`, `timeGridDay`), список тижня (`listWeek`).
 * - Тиждень з понеділка й номери тижнів за ISO, час 24 години, пояс — користувача (SPEC §11); назва періоду —
 *   форматом кіта (місяць у називному відмінку, без «р.»).
 * - Перетягують лише подію цілком (без зміни тривалості), і лише ту, яку можна переносити. Після кидка календар
 *   повертає FullCalendar на дані: подію на нове місце ставить `events` від власника (оптимістично).
 */

const FC_VIEWS: Record<CalendarView, string> = {
  month: "dayGridMonth",
  week: "timeGridWeek",
  day: "timeGridDay",
  agenda: "listWeek",
}
const PLUGINS = [dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]
const EVENT_TIME_FORMAT = {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
} as const
/** Подія без людини — нейтральний колір, щоб не сплутати з першою людиною легенди. */
const NO_PERSON_COLOR = "var(--muted-foreground)"
/** Перша година, до якої тиждень і день прокручуються на старті. */
const SCROLL_TIME = "08:00:00"

export interface CalendarViewsProps extends CalendarCreate {
  label: string
  events: readonly CalendarEvent[]
  people: readonly CalendarPerson[]
  view: CalendarView
  views: readonly CalendarView[]
  onViewChange: (view: CalendarView) => void
  onRangeChange: (range: CalendarRange) => void
  onMove?: (event: CalendarEvent, move: CalendarMove) => void
  timeZone: string | undefined
  /** Дані оновлюються: `aria-busy` лише на сітці, а не на назві періоду й лічильнику (їх скрінрідер чує). */
  busy: boolean
  /** «Відкрити» в меню події для роутера; без нього — `<a href>`. */
  renderLink?: CalendarRenderLink
  /** Над сіткою, під панеллю: стан даних, «Показано N з M». */
  status?: React.ReactNode
  /** Замість сітки: FullCalendar лишається змонтованим (період той самий), але прихованим. */
  state?: React.ReactNode
}

/** Мітка FullCalendar з поясом ("2026-12-08T10:00:00+02:00") → мить ISO; календарна дата лишається датою. */
const toInstant = (value: string) =>
  isCalendarDate(value) ? value : new Date(value).toISOString()

/** Вид FullCalendar → вид кіта; іншого виду (`dayGridDay`) немає. */
const VIEW_OF = new Map(
  Object.entries(FC_VIEWS).map(([view, type]) => [type, view as CalendarView]),
)

const closeIcon = () => <XIcon aria-hidden className="size-4" />

export default function CalendarViews(props: CalendarViewsProps) {
  const { events, people, timeZone, onMove } = props
  const t = useErpUiT(ukCalendar)
  const { language } = useLanguage()
  const controller = useCalendarController()
  const root = React.useRef<HTMLDivElement>(null)
  const period = controller.view && periodOf(controller.view, timeZone)
  const title = usePeriodTitle(period, controller.view?.type)
  const create = useCalendarCreate(props, period, timeZone)
  // Меню й вікно тримають `id`, а подію беруть з `events`: оновлення з сервера (замок, перенесення) видно одразу.
  const [menuId, setMenuId] = React.useState<string | null>(null)
  const [movingId, setMovingId] = React.useState<string | null>(null)
  // Куди повернути фокус після меню чи вікна: FullCalendar міг уже замінити елемент події.
  const focusedEvent = useKeepEventFocus(root)
  const canMove = Boolean(onMove)
  const byId = React.useMemo(
    () => new Map(events.map((event) => [event.id, event])),
    [events],
  )
  const menuEvent = menuId ? byId.get(menuId) : undefined
  const movingEvent = movingId ? byId.get(movingId) : undefined
  // Меню зникає з анімацією вже тоді, коли вікно «Перенести…» взяло фокус: тоді меню його не повертає на подію.
  const isMoving = useLatest(Boolean(movingEvent && onMove))
  const inputs = React.useMemo(
    () => events.map((event) => toInput(event, people, canMove)),
    [events, people, canMove],
  )
  const locale = useCalendarLocale(language)
  const handlers = useCalendarHandlers(props, controller, setMenuId)
  useMenuExpanded(root, menuEvent?.id)

  React.useEffect(() => {
    const type = FC_VIEWS[props.view]
    if (controller.view && controller.view.type !== type)
      controller.changeView(type)
  }, [controller, props.view])

  return (
    <div
      ref={root}
      data-slot="calendar-views"
      aria-label={props.label}
      role="region"
      className="@container space-y-3"
    >
      <CalendarToolbar
        view={props.view}
        views={props.views}
        title={title}
        isTodayVisible={controller.getButtonState().today.isDisabled}
        onViewChange={props.onViewChange}
        onToday={() => {
          controller.today()
        }}
        onPrevious={() => {
          controller.prev()
        }}
        onNext={() => {
          controller.next()
        }}
        action={create.action}
      />
      {props.status}
      {props.state}
      <div
        data-slot="calendar-grid"
        aria-busy={props.busy}
        hidden={Boolean(props.state)}
        onPointerDownCapture={create.onPointerDownCapture}
      >
        <CalendarSkin
          controller={controller}
          plugins={PLUGINS}
          initialView={FC_VIEWS[props.view]}
          locale={locale}
          timeZone={timeZone ?? "local"}
          firstDay={1}
          weekNumberCalculation="ISO"
          eventTimeFormat={EVENT_TIME_FORMAT}
          slotHeaderFormat={EVENT_TIME_FORMAT}
          scrollTime={SCROLL_TIME}
          nowIndicator
          navLinks
          navLinkDayClick={FC_VIEWS.day}
          dayMaxEvents
          height="auto"
          editable={canMove}
          eventDurationEditable={false}
          events={inputs}
          {...handlers}
          dateClick={create.dateClick}
          canCreate={create.canCreate}
          popoverCloseContent={closeIcon}
          allDayText={t("calendar.allDay")}
          noEventsText={t("calendar.noEvents")}
        />
      </div>
      <CalendarEventMenu
        target={
          menuEvent
            ? {
                event: menuEvent,
                anchor: () => eventElementOf(root.current, menuEvent.id),
              }
            : null
        }
        canMove={canMove}
        renderLink={props.renderLink}
        onClose={() => {
          setMenuId(null)
        }}
        onMove={(event) => {
          setMenuId(null)
          setMovingId(event.id)
        }}
        focusAfter={() => (isMoving.current ? false : focusedEvent())}
      />
      {movingEvent && onMove ? (
        <CalendarMoveDialog
          event={movingEvent}
          timeZone={timeZone}
          onMove={(move) => {
            onMove(movingEvent, move)
          }}
          onClose={() => {
            setMovingId(null)
          }}
          finalFocus={focusedEvent}
        />
      ) : null}
    </div>
  )
}

/** Останнє значення для обробників FullCalendar: обробник той самий, тож сітка не малюється заново. */
function useLatest<T>(value: T) {
  const ref = React.useRef(value)
  React.useLayoutEffect(() => {
    ref.current = value
  })
  return ref
}

/**
 * Обробники FullCalendar — стабільні функції: нова функція в опціях змушує FullCalendar перемалювати всі події
 * (до `MAX_PER_PAGE`), а меню й вікно відкриваються часто.
 */
function useCalendarHandlers(
  props: CalendarViewsProps,
  controller: ReturnType<typeof useCalendarController>,
  openMenu: (id: string) => void,
) {
  const latest = useLatest(props)
  const { people } = props
  const canMove = Boolean(props.onMove)
  const datesSet = React.useCallback(
    (info: DatesSetInfo) => {
      const { onRangeChange, onViewChange, view, timeZone } = latest.current
      const start = toInstant(info.startStr)
      const end = toInstant(info.endStr)
      onRangeChange({
        start,
        end,
        startDate: todayIn(timeZone, new Date(start)),
        endDate: todayIn(timeZone, new Date(end)),
      })
      // Число дня (`navLinks`) переводить FullCalendar у вид дня сам: панель іде за ним.
      const shown = VIEW_OF.get(info.view.type)
      if (shown && shown !== view) onViewChange(shown)
    },
    [latest],
  )
  const eventClick = React.useCallback(
    (info: EventClickInfo) => {
      info.jsEvent.preventDefault()
      if (hasMenu(eventOf(info), canMove)) openMenu(info.event.id)
    },
    [canMove, openMenu],
  )
  const eventDidMount = React.useCallback(
    (info: MountInfo<EventDisplayInfo>) => {
      info.el.dataset.calendarEvent = info.event.id
      if (hasMenu(eventOf(info), canMove))
        info.el.setAttribute("aria-haspopup", "menu")
    },
    [canMove],
  )
  // «Весь день» і години — різні поля запису: мишею подію між ними не перекидають, як і з клавіатури. У місяці
  // кожна клітинка — день, а подія з часом лишається з часом.
  const eventAllow = React.useCallback(
    (span: DateSpanApi, dragged: { allDay: boolean } | null) =>
      !dragged ||
      dragged.allDay === span.allDay ||
      (!dragged.allDay && controller.view?.type === FC_VIEWS.month),
    [controller],
  )
  const eventDrop = React.useCallback(
    (info: EventDropInfo) => {
      const event = eventOf(info)
      const { startStr, endStr, allDay } = info.event
      // Дані — у власника: FullCalendar повертає подію, нове місце прийде в `events`.
      info.revert()
      if (allDay !== Boolean(event.allDay)) return
      latest.current.onMove?.(event, {
        start: toInstant(startStr),
        end: endStr ? toInstant(endStr) : null,
        allDay,
      })
    },
    [latest],
  )
  const eventContent = React.useCallback(
    (info: EventDisplayInfo) => (
      <CalendarEventContent info={info} people={people} />
    ),
    [people],
  )
  return {
    datesSet,
    eventClick,
    eventDidMount,
    eventAllow,
    eventDrop,
    eventContent,
  }
}

/** Подія з відкритим меню — `aria-expanded` (меню без кнопки-тригера, тож Base UI його не ставить). */
function useMenuExpanded(
  root: React.RefObject<HTMLElement | null>,
  id: string | undefined,
) {
  React.useEffect(() => {
    if (!id) return
    const element = eventElementOf(root.current, id)
    element?.setAttribute("aria-expanded", "true")
    return () => {
      element?.removeAttribute("aria-expanded")
    }
  }, [root, id])
}

/** У меню події є пункти: «Відкрити» чи перенесення (або причина, чому не можна). */
const hasMenu = (event: CalendarEvent, canMove: boolean) =>
  canMove || Boolean(event.href && isSafeHref(event.href))

/** Подія кіта → подія FullCalendar: колір людини, перетягування лише без причини й поки не переноситься. */
function toInput(
  event: CalendarEvent,
  people: readonly CalendarPerson[],
  canMove: boolean,
): EventInput {
  const color = personColor(people, event.personId)
  return {
    id: event.id,
    title: event.title,
    start: event.start,
    ...(event.end ? { end: event.end } : {}),
    allDay: Boolean(event.allDay),
    color: color ? `var(--chart-${String(color)})` : NO_PERSON_COLOR,
    startEditable: canMove && !event.moveReason && !event.isMoving,
    // Без меню подія не кнопка: Tab на ній нічого б не робив.
    interactive: hasMenu(event, canMove),
    [EVENT_PROP]: event,
    isMoving: event.isMoving === true,
  }
}

/** Код мови FullCalendar: за ним він бере Intl для назв днів і місяців. */
const CALENDAR_CODES: Record<Language, string> = {
  uk: "uk",
  en: "en-GB",
  ru: "ru",
  de: "de-DE",
}

/**
 * Мова FullCalendar з рядків кіта: тиждень з понеділка, «ще N», підказки посилань дня. Файлів мов FullCalendar кіт не
 * бере, тож кожен рядок, який він показує чи читає скрінрідеру, має бути тут, інакше він англійський.
 */
function useCalendarLocale(language: Language): LocaleInput {
  const t = useErpUiT(ukCalendar)
  return React.useMemo(
    () => ({
      code: CALENDAR_CODES[language],
      moreLinkText: (count: number) => t("calendar.more", { count }),
      moreLinkHint: (count: number) => t("calendar.moreHint", { count }),
      navLinkHint: (dateText: string) =>
        t("calendar.dayLink", { date: dateText }),
      closeHint: t("calendar.close"),
      // Заголовок рядків з часом у тижні й дні та назва списку подій дня в агенді: їх чує лише скрінрідер.
      timedText: t("calendar.timed"),
      eventsHint: t("calendar.dayEvents"),
    }),
    [language, t],
  )
}

/**
 * Назва періоду форматом кіта: «грудень 2026», «30 листопада – 6 грудня 2026», «8 грудня 2026».
 */
function usePeriodTitle(
  period: DateRange | undefined,
  viewType: string | undefined,
): string {
  const format = useFormat()
  if (!period) return ""
  const { from, to } = period
  if (viewType === FC_VIEWS.month) return format.date(from, "monthYear")
  if (from === to) return format.date(from, "long")
  return format.dateRange(from, to, "long")
}
