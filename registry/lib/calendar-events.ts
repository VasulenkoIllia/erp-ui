/**
 * Події календаря без React і без FullCalendar (UI08, ADR-0105): тип події, кольори людей, період запиту, нове
 * місце події після перенесення й порожнє місце, де створюють нову (ADR-0122). Їх беруть `erp/event-calendar` і `templates/list-calendar`.
 *
 * - Подія з часом — мітки ISO 8601 (`2026-12-08T08:00:00.000Z`), показ — у поясі користувача. Подія на весь
 *   день — календарні дати, `end` не включно (`2026-12-09` → `2026-12-10` — один день), як у FullCalendar і RFC 5545.
 * - Колір — номер кольору графіків теми (`--chart-1` … `--chart-5`) за місцем людини в переліку `people`: кольори
 *   йдуть по колу, тому на події завжди є ім'я чи ініціали (колір не єдина ознака, WCAG 1.4.1).
 * - Перенесення зберігає тривалість: подія з часом зсувається на ту саму кількість мілісекунд, на весь день — на
 *   ту саму кількість днів.
 */
import {
  addDays,
  daysBetween,
  instantIn,
  todayIn,
  type CalendarDate,
  type DateRange,
} from "@/registry/lib/dates"
import { formatDate } from "@/registry/lib/format-core"

/** Подання календаря: місяць, тиждень, день, агенда (перелік подій тижня). */
export const CALENDAR_VIEWS = ["month", "week", "day", "agenda"] as const
export type CalendarView = (typeof CALENDAR_VIEWS)[number]

/** Скільки кольорів людей у темі: `--chart-1` … `--chart-5` (design/palette-tokens.json). */
export const CALENDAR_COLOR_COUNT = 5

export interface CalendarPerson {
  id: string
  name: string
}

export interface CalendarEvent {
  /** Унікальний і для кожного повтору серії: за ним календар тримає фокус і перенесення. */
  id: string
  title: string
  /** Початок: мітка ISO 8601; з `allDay` — календарна дата (`"2026-12-08"`). */
  start: string
  /** Кінець, не включно, того ж виду, що й початок; немає — подія без тривалості (на весь день — один день). */
  end?: string | null
  /** Подія на весь день: `start` і `end` — календарні дати. */
  allDay?: boolean
  /** Людина події (`CalendarPerson.id`): колір, ініціали й ім'я для скрінрідера. */
  personId?: string | null
  /** Чому подію не можна перенести: текст у меню, подію не тягнуть. Немає — можна. */
  moveReason?: string
  /** Іде перенесення: позначка на події, ще раз не переносять. */
  isMoving?: boolean
  /** Хто зараз редагує запис (SPEC §8.1, стан 15). */
  lockedBy?: string
  /** Адреса запису: пункт «Відкрити» в меню події. */
  href?: string
}

/** Нове місце події: те, що отримує `onMove`. */
export interface CalendarMove {
  start: string
  end: string | null
  allDay: boolean
}

/** Видимий період календаря, `end` не включно: миті ISO 8601 і ті самі межі днями в поясі календаря. */
export interface CalendarRange {
  start: string
  end: string
  startDate: CalendarDate
  endDate: CalendarDate
}

/** Порожнє місце календаря, де створюють подію: готові значення полів дати й часу нової форми. */
export interface CalendarSlot {
  /** День у поясі календаря. */
  date: CalendarDate
  /** Початок «HH:mm» у поясі календаря; `""` — вибрано лише день. */
  time: string
  /** Вибрано рядок «весь день» (тиждень, день). У місяці — `false`: день вибрано, а годину ще ні. */
  allDay: boolean
}

/** Номер кольору людини (1…5) за її місцем у переліку; людини немає в переліку — `undefined`. */
export function personColor(
  people: readonly CalendarPerson[],
  personId: string | null | undefined,
): number | undefined {
  if (!personId) return undefined
  const index = people.findIndex(({ id }) => id === personId)
  return index < 0 ? undefined : (index % CALENDAR_COLOR_COUNT) + 1
}

/** Дата й час початку події в поясі: поля вікна «Перенести…». Подія на весь день — без часу. */
export function eventStartParts(
  event: Pick<CalendarEvent, "start" | "allDay">,
  timeZone: string | undefined,
): { date: CalendarDate; time: string } {
  if (event.allDay) return { date: event.start.slice(0, 10), time: "" }
  const at = new Date(event.start)
  return {
    date: todayIn(timeZone, at),
    time: formatDate(at, "time", "uk", { timeZone }),
  }
}

/**
 * Подія з новим першим днем (і часом): тривалість та сама. `time` — «HH:mm» у поясі `timeZone`; подія на весь
 * день його не має. Час, якого в поясі немає (перехід на літній), — як у `instantIn`.
 */
export function movedEvent(
  event: Pick<CalendarEvent, "start" | "end" | "allDay">,
  date: CalendarDate,
  time: string,
  timeZone: string | undefined,
): CalendarMove {
  if (event.allDay) {
    const from = event.start.slice(0, 10)
    const days = daysBetween(from, date)
    return {
      start: date,
      end: event.end ? addDays(event.end.slice(0, 10), days) : null,
      allDay: true,
    }
  }
  const start = instantIn(date, time, timeZone)
  const duration = event.end
    ? new Date(event.end).getTime() - new Date(event.start).getTime()
    : undefined
  return {
    start: start.toISOString(),
    end:
      duration === undefined
        ? null
        : new Date(start.getTime() + duration).toISOString(),
    allDay: false,
  }
}

/**
 * Місце, по якому клацнули: день чи мітка часу з поясом від FullCalendar. Часу, якого в поясі немає (перехід на
 * літній), календар не дає: мітка вже зсунута.
 */
export function clickedSlot(
  { dateStr, allDay }: { dateStr: string; allDay: boolean },
  { isMonth, timeZone }: { isMonth: boolean; timeZone: string | undefined },
): CalendarSlot {
  return {
    ...eventStartParts({ start: dateStr, allDay }, timeZone),
    allDay: allDay && !isMonth,
  }
}

/** Місце для кнопки «Створити»: сьогодні, якщо воно в періоді (межі включно), інакше перший день періоду. */
export function periodSlot(
  { from, to }: DateRange,
  today: CalendarDate,
): CalendarSlot {
  const isTodayShown = from <= today && today <= to
  return { date: isTodayShown ? today : from, time: "", allDay: false }
}

/** Чи подію вже поставили на це місце: вікно «Перенести…» без змін нічого не надсилає. */
export function isSameMove(
  event: Pick<CalendarEvent, "start" | "allDay">,
  move: CalendarMove,
): boolean {
  if (Boolean(event.allDay) !== move.allDay) return false
  return move.allDay
    ? event.start.slice(0, 10) === move.start
    : new Date(event.start).getTime() === new Date(move.start).getTime()
}

/** Поля запису з початком і кінцем події: `startsAt`, `endsAt`. */
export interface CalendarFields {
  start: string
  /**
   * Кінець, не включно. Без нього (задача з терміном) — фільтр лише за початком; з ним кінець має бути в кожного
   * запису, інакше сервер не віддасть подію за `<кінець>_gt`.
   */
  end?: string
  /** Ознака «на весь день»; без неї — за значенням: календарна дата без часу. */
  allDay?: string
  /** Поля — календарні дати без часу (термін задачі): період фільтру — днями в поясі календаря, а не митями. */
  isDateOnly?: boolean
}

/**
 * Фільтр запиту за видимим періодом (ADR-0002, `<поле>_<оп>`). З кінцем — події, що перетинають період:
 * `start_lt=<кінець періоду>&end_gt=<початок>`; без кінця — ті, що починаються в ньому. Поля-дати
 * (`isDateOnly`) — межами днями: мітка й дата рядками не порівнюються.
 */
export function calendarRangeFilter(
  range: CalendarRange,
  fields: CalendarFields,
): Record<string, string> {
  const [from, to] = fields.isDateOnly
    ? [range.startDate, range.endDate]
    : [range.start, range.end]
  return fields.end
    ? {
        [`${fields.start}_lt`]: to,
        [`${fields.end}_gt`]: from,
      }
    : {
        [`${fields.start}_gte`]: from,
        [`${fields.start}_lt`]: to,
      }
}
