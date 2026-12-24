/**
 * Правила повтору задачі для сервера на TypeScript і моків (ADR-0115), окремо від контракту: сторінки, яким потрібні
 * лише схема й типи задачі, не тягнуть розрахунку повторень (`lib/recurrence`).
 *
 * - `taskRecurrenceErrors` — перевірка запиту: правило з підмножини кіта, перший день без часу, строк обов'язковий.
 * - `closesRecurringTask` — зміна, після якої сервер створює наступну задачу.
 * - `nextTaskDueDate` і `nextTaskOf` — строк і поля наступної задачі.
 */
import { addDays, isCalendarDate, type CalendarDate } from "@/lib/dates"
import {
  recurrenceOccurrences,
  recurrenceSchema,
  recurrenceStartParts,
  type Recurrence,
} from "@/lib/recurrence"

import {
  DEFAULT_TASK_STATUS,
  isOpenTaskStatus,
  MILESTONE,
  NEXT_TASK_ID,
  PROJECT_ID,
  RECURRENCE,
  RESPONSIBLE_ID,
} from "./contract"

/** Повтор задачі в записі: правило, яке сервер зберігає як є. */
type StoredRecurrence = Readonly<Recurrence> | null | undefined

/** Той самий повтор за трьома полями: порядок ключів JSON (бекенд на `jsonb` переставляє їх) не важить. */
const RECURRENCE_KEYS = ["start", "rule", "timeZone"] as const

const sameRecurrence = (a: unknown, b: unknown) => {
  if (a == null || b == null) return a == null && b == null
  if (typeof a !== "object" || typeof b !== "object") return false
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  return RECURRENCE_KEYS.every((key) => left[key] === right[key])
}

/**
 * Перевірка повтору в запиті (ADR-0115): правило з підмножини кіта (`recurrenceSchema`) і перший день без часу —
 * лише коли повтор змінюють; строк обов'язковий, коли змінюють повтор чи строк. Збережене правило поза підмножиною
 * (імпорт, інша система) не заважає закрити, перенести чи перейменувати задачу. `next` — задача після зміни,
 * `previous` — до неї (створення — без нього); `undefined` — помилок немає.
 */
export function taskRecurrenceErrors(
  next: Readonly<Record<string, unknown>>,
  previous?: Readonly<Record<string, unknown>>,
): Record<string, string> | undefined {
  const value = next[RECURRENCE]
  if (value == null) return undefined
  const isRecurrenceChanged =
    !previous || !sameRecurrence(value, previous[RECURRENCE])
  if (isRecurrenceChanged) {
    const parsed = recurrenceSchema.safeParse(value)
    if (
      !parsed.success ||
      recurrenceStartParts(parsed.data.start)?.time !== null
    )
      return { [RECURRENCE]: "invalid" }
  }
  const isDueChanged = !previous || next.dueDate !== previous.dueDate
  if (!isRecurrenceChanged && !isDueChanged) return undefined
  return next.dueDate ? undefined : { dueDate: "required" }
}

/**
 * Зміна, після якої сервер створює наступну задачу (ADR-0115): задача з повтором перейшла з відкритого етапу в
 * закритий і наступної ще не має. Створення одразу закритою (`previous` немає) — теж закриття. Поля, яких бекенд
 * не веде, — як порожні.
 */
export function closesRecurringTask(
  next: {
    readonly status: string
    readonly recurrence?: StoredRecurrence
    readonly nextTaskId?: string | null
  },
  previous?: { readonly status: string },
): boolean {
  return (
    next.recurrence != null &&
    next.nextTaskId == null &&
    !isOpenTaskStatus(next.status) &&
    (previous === undefined || isOpenTaskStatus(previous.status))
  )
}

/**
 * Строк наступної задачі повтору (ADR-0115): перша дата розкладу, пізніша і за строк закритої, і за `today`
 * (сьогодні компанії, ADR-0112); пропущені дати не повертаються. Строк не календарною датою (мітка з часом від
 * іншого бекенду) — як без строку: від сьогодні. `null` — розклад закінчився (`UNTIL`, `COUNT`) чи правило поза
 * підмножиною кіта.
 */
export function nextTaskDueDate(
  recurrence: Recurrence,
  dueDate: string | null | undefined,
  today: CalendarDate,
): CalendarDate | null {
  const after =
    dueDate && isCalendarDate(dueDate) && dueDate > today ? dueDate : today
  const [next] = recurrenceOccurrences(recurrence, {
    limit: 1,
    from: addDays(after, 1),
  })
  return next?.date ?? null
}

/** Поля модуля, які наступна задача копіює з закритої. */
const COPIED_FIELDS: readonly string[] = [
  "title",
  "description",
  PROJECT_ID,
  RESPONSIBLE_ID,
  MILESTONE,
  RECURRENCE,
]

/**
 * Наступна задача повтору (ADR-0115): копія закритої — назва, опис, проект, відповідальний, віха, повтор із тим
 * самим `start` і поля розширення (`extensionFields` — їхні ключі); етап за замовчуванням і новий строк. Службові
 * поля рядка бекенду (автор, мітки, позиція) не копіюються.
 */
export function nextTaskOf(
  task: Readonly<Record<string, unknown>>,
  dueDate: CalendarDate,
  extensionFields: readonly string[] = [],
): Record<string, unknown> {
  const copied = [...COPIED_FIELDS, ...extensionFields]
    .filter((key) => key in task)
    .map((key): [string, unknown] => [key, task[key]])
  return {
    ...Object.fromEntries(copied),
    status: DEFAULT_TASK_STATUS,
    dueDate,
    [NEXT_TASK_ID]: null,
  }
}
