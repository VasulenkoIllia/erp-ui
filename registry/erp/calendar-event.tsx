import * as React from "react"
import type { EventDisplayInfo } from "@fullcalendar/react"
import { LockKeyholeIcon } from "lucide-react"

import { initials } from "@/registry/erp/user-menu"
import type {
  CalendarEvent,
  CalendarPerson,
} from "@/registry/lib/calendar-events"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukCalendar } from "@/registry/lib/i18n-uk-calendar"
import { cn } from "@/registry/lib/utils"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/registry/ui/dropdown-menu"
import { Spinner } from "@/registry/ui/spinner"

/**
 * Частина erp/event-calendar (лінивий чанк): вміст події й меню події (UI08, ADR-0105). Ставиться разом з erp/event-calendar.
 *
 * - На події — час, назва й людина: у місяці та на весь день ініціали (повне ім'я чує скрінрідер), у тижні, дні
 *   й списку — ім'я. Колір людини — лише додаток (WCAG 1.4.1).
 * - Подія — кнопка FullCalendar (`role="button"`, Tab, Enter, пробіл). Натиск відкриває меню біля неї: «Відкрити»
 *   (адреса запису) і «Перенести…» чи причина, чому не можна (SPEC §8.4). Після закриття фокус — знову на подію.
 */

/** Подія календаря кіта в `extendedProps` події FullCalendar. */
export const EVENT_PROP = "erpEvent"

export function eventOf(info: Pick<EventDisplayInfo, "event">): CalendarEvent {
  return info.event.extendedProps[EVENT_PROP] as CalendarEvent
}

/**
 * - `compact` — у місяці й на весь день: рядок «час, назва, ініціали»; у вузькій клітинці час чує лише скрінрідер.
 * - `short` — коротка подія в тижні й дні: рядок «назва, ініціали», час чує лише скрінрідер.
 * - `column` — подія в тижні й дні: назва, під нею час та ім'я.
 * - `agenda` — у списку: час, поруч назва й під нею ім'я.
 */
type EventKind = "compact" | "short" | "column" | "agenda"

function kindOf(info: EventDisplayInfo): EventKind {
  if (info.view.type.startsWith("list")) return "agenda"
  if (info.view.type.startsWith("timeGrid") && !info.event.allDay)
    return info.isShort ? "short" : "column"
  return "compact"
}

export function CalendarEventContent({
  info,
  people,
}: {
  info: EventDisplayInfo
  people: readonly CalendarPerson[]
}) {
  const event = eventOf(info)
  const name = people.find(({ id }) => id === event.personId)?.name
  const kind = kindOf(info)
  const time = info.timeText ? (
    <span
      className={cn(
        info.timeClass,
        // Коротка подія й вузька клітинка місяця: місце — назві, час чує скрінрідер.
        (kind === "short" || (kind === "compact" && info.isNarrow)) &&
          "sr-only",
        // У рядку з ім'ям час цілий, обрізається ім'я.
        kind === "column" && "shrink-0",
      )}
    >
      {info.timeText}
    </span>
  ) : null
  const title = (
    <span className={cn(info.titleClass, "min-w-0 truncate")}>
      {event.title}
    </span>
  )
  const fullName = name ? (
    // Ім'я в рядку з часом поступається першим (`order-2`: час FullCalendar має `order-1`).
    <span className="order-2 min-w-0 shrink-1000 truncate text-xs">
      <span className="sr-only">,</span> {name}
    </span>
  ) : null
  // Пробіли між частинами — для назви події в скрінрідері («10:00 Нарада, …»); у flex їх не видно.
  if (kind === "column")
    return (
      <>
        <span className="flex min-w-0 items-center gap-1">
          {title}
          <EventMarks event={event} />
        </span>{" "}
        <span className="flex min-w-0 items-center gap-1">
          {time}
          {fullName}
        </span>
      </>
    )
  if (kind === "agenda")
    return (
      <>
        {time} {/* Ім'я під назвою: на телефоні назва бере всю ширину рядка. */}
        {/* На вузькому рядок — стовпець з `items-start`: без `max-w-full` довга назва ширша за рядок. */}
        <span className="flex max-w-full min-w-0 grow flex-col">
          {title}
          <span className="flex min-w-0 items-center gap-1">
            {fullName}
            <EventMarks event={event} />
          </span>
        </span>
      </>
    )
  return (
    <>
      {time} {title}
      {name ? <PersonInitials name={name} /> : null}
      <EventMarks event={event} />
    </>
  )
}

/** Ініціали на події (колір людини — лише додаток), повне ім'я — для скрінрідера. */
function PersonInitials({ name }: { name: string }) {
  return (
    <>
      <span
        aria-hidden
        className="ms-auto shrink-0 rounded-sm bg-(--fc-event-color)/25 px-1 text-xs font-medium"
      >
        {initials(name)}
      </span>
      <span className="sr-only">, {name}</span>
    </>
  )
}

/** Позначки події: хтось редагує запис, перенесення ще йде. */
function EventMarks({ event }: { event: CalendarEvent }) {
  const t = useErpUiT(ukCalendar)
  return (
    <>
      {event.lockedBy ? (
        <span className="shrink-0 self-center">
          <LockKeyholeIcon aria-hidden className="size-3.5" />
          <span className="sr-only">
            , {t("calendar.event.lockedBy", { name: event.lockedBy })}
          </span>
        </span>
      ) : null}
      {event.isMoving ? (
        <span className="shrink-0 self-center">
          <Spinner aria-hidden className="size-3.5" />
          <span className="sr-only">, {t("calendar.event.moving")}</span>
        </span>
      ) : null}
    </>
  )
}

/** Відкрите меню: подія й елемент події, біля якого воно стоїть (функція: FullCalendar міг замінити елемент). */
export interface CalendarEventMenuTarget {
  event: CalendarEvent
  anchor: () => Element | null
}

/** Посилання «Відкрити» для роутера: `(href) => <Link to={href} />`; вміст підставляє пункт меню. */
export type CalendarRenderLink = (href: string) => React.ReactElement

// Вміст посилання — пункт меню (render Base UI підставляє його в <a>).
// eslint-disable-next-line jsx-a11y-x/anchor-has-content -- див. коментар вище
const defaultRenderLink: CalendarRenderLink = (href) => <a href={href} />

/** Адреса запису від модуля: відносна (без схеми) чи http(s), не `javascript:` і не `//інший-сайт`. */
export const isSafeHref = (href: string) =>
  /^https?:/i.test(href) ||
  (!/^[a-z][a-z0-9+.-]*:/i.test(href) && !href.startsWith("//"))

export function CalendarEventMenu({
  target,
  canMove,
  renderLink = defaultRenderLink,
  onClose,
  onMove,
  focusAfter,
}: {
  target: CalendarEventMenuTarget | null
  /** Календар узагалі дає переносити (`onMove`); без нього пункту немає. */
  canMove: boolean
  renderLink?: CalendarRenderLink
  onClose: () => void
  onMove: (event: CalendarEvent) => void
  /** Куди повернути фокус: елемент події, а не той, що FullCalendar уже замінив; `false` — фокус уже взяло вікно. */
  focusAfter: () => HTMLElement | null | false
}) {
  const t = useErpUiT(ukCalendar)
  const popup = React.useRef<HTMLDivElement>(null)
  // Поки меню зникає (анімація), вміст і місце лишаються від останньої події.
  const [last, setLast] = React.useState(target)
  if (target && target.event !== last?.event) setLast(target)
  const current = target ?? last
  const event = current?.event
  const reason = event
    ? moveReasonOf(event, t("calendar.reason.moving"))
    : undefined
  return (
    <DropdownMenu
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      onOpenChangeComplete={(open) => {
        // Меню без кнопки-тригера відкривається без вибраного пункту: Enter і стрілки — з першого пункту.
        if (open)
          popup.current
            ?.querySelector<HTMLElement>('[role="menuitem"]')
            ?.focus()
      }}
    >
      <DropdownMenuContent
        ref={popup}
        anchor={current?.anchor}
        finalFocus={focusAfter}
        aria-label={event?.title}
        className="w-64"
      >
        {event ? (
          <DropdownMenuGroup>
            <DropdownMenuLabel className="whitespace-normal">
              {event.title}
            </DropdownMenuLabel>
            {event.href && isSafeHref(event.href) ? (
              <DropdownMenuItem render={renderLink(event.href)}>
                {t("calendar.event.open")}
              </DropdownMenuItem>
            ) : null}
            {canMove && reason ? (
              // Причина — текст для читання, а не вимкнена дія: повний контраст (WCAG 1.4.3).
              <DropdownMenuItem
                disabled
                className="whitespace-normal text-muted-foreground data-disabled:opacity-100"
              >
                {reason}
              </DropdownMenuItem>
            ) : canMove ? (
              <DropdownMenuItem
                onClick={() => {
                  onMove(event)
                }}
              >
                {t("calendar.event.move")}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuGroup>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Причина, чому подію не можна перенести зараз: своя причина запису чи перенесення, що ще йде. */
export function moveReasonOf(
  event: CalendarEvent,
  movingText: string,
): string | undefined {
  if (event.moveReason) return event.moveReason
  return event.isMoving ? movingText : undefined
}
