/**
 * Контракт модуля I1 «Проекти й задачі» (SPEC §14, §17; ADR-0002, ADR-0039, ADR-0114).
 *
 * Ресурси (`/api/v1/<ресурс>`, плоскі параметри списку, відповідь `{ data, total }`):
 * - `projects` — проекти: назва, опис, статус, відповідальний, строк.
 * - `tasks` — задачі: назва, опис, етап (`status`), проект (`projectId`), відповідальний, строк.
 *   Задачі проекту — `GET /tasks?projectId=<id>`, особисті — `?projectId=null`.
 * - Закріплення угорі списку — `PUT`/`DELETE /<ресурс>/:id/pin` (ADR-0024); розмір сторінки й згорнуті
 *   колонки дошки — `/me/list-settings/<ресурс>` (ADR-0100).
 * - Права — `<ресурс>:<дія>`: `read`, `create`, `update`, `delete` (ADR-0014), також `:own` — лише
 *   свої записи (ADR-0039): відповідальний — `responsibleId`, `id` людини з довідника `users`.
 *
 * Особиста задача (ADR-0114) — задача без проекту (`projectId: null`): її бачить і змінює лише
 * відповідальний, хоч би які права має роль, решті сервер відповідає 404 на всіх шляхах читання й
 * зміни (список, `total`, лічильники, пошук, вибір запису, картка, стрічка, кошик, масові дії,
 * експорт). Відповідальний особистої задачі обов'язковий (`POST` без нього — автор, `PATCH` з `null` —
 * 422 `responsibleId: required`); передача колезі робить задачу його особистою, автор доступ втрачає.
 * Журнал аудиту компанії пише дію над особистою задачею без назви й змін.
 *
 * `projectId` — проект компанії запису, інакше 422 `projectId: invalid`. Видалений проект лишає свої
 * задачі з його `projectId` (у полі «Проект» — «Запис не знайдено»), відновлення повертає зв'язок.
 *
 * Строк — календарний день `РРРР-ММ-ДД` (ADR-0112), прострочення — день компанії. Етап задачі змінює
 * `PATCH` з `version` (дошка, форма, календар); конфлікт — 409 з `current`. Поля й етапи розширення проекту
 * (ADR-0020) входять у схему через `taskSchemaFor` і `projectSchemaFor`.
 *
 * Повтор і віха (ADR-0115): `recurrence` — правило з `lib/recurrence` (ADR-0104), `start` — перший строк серії
 * без часу; задача з повтором потребує строку (422 `dueDate: required`, коли змінюють повтор чи строк). Коли таку задачу закривають (`done` чи
 * `cancelled`), сервер у тій самій зміні створює наступну і пише її `id` у `nextTaskId` закритої; задача з
 * `nextTaskId` наступної вже не створює (правила — `next-task-rules.ts`). `milestone` — віха проекту.
 */
import { z } from "zod"

import { recordBaseSchema } from "@/lib/api"
import { isCalendarDate } from "@/lib/dates"
import {
  extendSchema,
  type ExtensionField,
  type ExtensionValues,
} from "@/lib/extension-fields-core"
import type { LocalizedText } from "@/lib/localized-text"
import type { Recurrence } from "@/lib/recurrence"
import { statusSchema, type ExtensionStatusChanges } from "@/lib/statuses-core"

export { PROJECTS, TASKS, TASKS_RESOURCES } from "./resources"

/** Етапи задачі модуля — колонки дошки; розширення додає свої (`statuses`). */
export const TASK_STATUSES = [
  "todo",
  "in_progress",
  "done",
  "cancelled",
] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]
/** Етап нової задачі, якщо форма його не передала. */
export const DEFAULT_TASK_STATUS: TaskStatus = "todo"
/** Закриті етапи: решта, зокрема етапи розширення, — задача в роботі (прострочення, «Відкриті»). */
export const CLOSED_TASK_STATUSES: readonly string[] = ["done", "cancelled"]

/** Задача ще в роботі: строк у минулому — прострочення. */
export const isOpenTaskStatus = (status: string) =>
  !CLOSED_TASK_STATUSES.includes(status)

/** Статуси проекту модуля; розширення додає свої. */
export const PROJECT_STATUSES = ["active", "on_hold", "completed"] as const
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]
export const DEFAULT_PROJECT_STATUS: ProjectStatus = "active"

/** Найдовша назва задачі чи проекту: довша — 422 `too_long`. */
export const TITLE_MAX_LENGTH = 200
/** Найдовший опис. */
export const DESCRIPTION_MAX_LENGTH = 10_000

/** Ключ поля відповідального: той самий у колонці, фільтрі, шапці картки й формі. */
export const RESPONSIBLE_ID = "responsibleId" as const
/** Ключ поля проекту задачі. */
export const PROJECT_ID = "projectId" as const
/** Значення фільтра `projectId` «без проекту»: особисті задачі (`GET /tasks?projectId=null`). */
export const NO_PROJECT = "null"
/** Ключ позначки віхи (ADR-0115): фільтр, поле форми. */
export const MILESTONE = "milestone" as const
/** Ключ повтору задачі (ADR-0115). */
export const RECURRENCE = "recurrence" as const
/** Ключ наступної задачі повтору: поле, яке пише лише сервер (ADR-0115). */
export const NEXT_TASK_ID = "nextTaskId" as const

/** Поле відповідального — запис із довідника `users`, як поле-запис розширення (ADR-0030). */
export const responsibleExtensionField = (label: LocalizedText) =>
  ({
    id: RESPONSIBLE_ID,
    type: "record",
    label,
    resource: "users",
    labelField: "name",
    descriptionField: "email",
  }) satisfies ExtensionField

/** Поле проекту задачі — запис із ресурсу `projects`. */
export const projectExtensionField = (label: LocalizedText) =>
  ({
    id: PROJECT_ID,
    type: "record",
    label,
    resource: "projects",
    labelField: "name",
  }) satisfies ExtensionField

/** Віха — поле «так/ні», як поле розширення: фільтр, поле форми й порівняння при конфлікті дає кіт. */
export const milestoneExtensionField = (label: LocalizedText) =>
  ({ id: MILESTONE, type: "boolean", label }) satisfies ExtensionField

const calendarDay = z.string().refine(isCalendarDate)

/**
 * Повтор у відповіді сервера: рядки без перевірки правила. Правило поза підмножиною кіта картка показує текстом, а
 * перевіряє запит `taskRecurrenceErrors` з `next-task-rules.ts`.
 */
const storedRecurrence = z.object({
  start: z.string(),
  rule: z.string(),
  timeZone: z.string(),
})

/** Поля, що є в кожному записі ресурсу: компанія, закріплення читачем, відповідальний, строк. */
const commonShape = {
  companyId: z.string().nullable().optional(),
  pinned: z.boolean().optional(),
  [RESPONSIBLE_ID]: z.string().nullable().optional(),
  description: z.string().max(DESCRIPTION_MAX_LENGTH).default(""),
  /** Строк — календарний день; `null` — без строку. */
  dueDate: calendarDay.nullable().default(null),
}

const projectShape = recordBaseSchema.extend({
  ...commonShape,
  name: z.string().trim().min(1).max(TITLE_MAX_LENGTH),
})

const taskShape = recordBaseSchema.extend({
  ...commonShape,
  title: z.string().trim().min(1).max(TITLE_MAX_LENGTH),
  /** Проект задачі; `null` — особиста задача (ADR-0114). */
  [PROJECT_ID]: z.string().nullable().default(null),
  /** Віха — ключова дата проекту (ADR-0115). */
  [MILESTONE]: z.boolean().default(false),
  /** Повтор (ADR-0104, ADR-0115); `null` — без повтору. */
  [RECURRENCE]: storedRecurrence.nullable().default(null),
  /** Наступна задача повтору: пише сервер, коли задачу закрили (ADR-0115). */
  [NEXT_TASK_ID]: z.string().nullable().default(null),
})

/** Те, що схема запису бере з розширення проекту: нові поля й статуси (етапи). */
export interface TasksSchemaExtension<K extends string> {
  readonly fields?: readonly ExtensionField[]
  readonly statuses?: ExtensionStatusChanges<K>
}

/** Схема проекту зі статусами й полями розширення; статус за замовчуванням — `active`. */
export function projectSchemaFor(
  extension?: TasksSchemaExtension<ProjectStatus>,
) {
  return extendSchema(
    projectShape.extend({
      status: statusSchema(PROJECT_STATUSES, extension?.statuses).default(
        DEFAULT_PROJECT_STATUS,
      ),
    }),
    extension?.fields,
  )
}

/** Схема задачі з етапами й полями розширення; етап за замовчуванням — `todo`. */
export function taskSchemaFor(extension?: TasksSchemaExtension<TaskStatus>) {
  return extendSchema(
    taskShape.extend({
      status: statusSchema(TASK_STATUSES, extension?.statuses).default(
        DEFAULT_TASK_STATUS,
      ),
    }),
    extension?.fields,
  )
}

/** Проект у списку й картці; `status` — ключ модуля чи розширення. */
export type Project = z.output<typeof projectShape> & {
  status: string
} & ExtensionValues
/** Задача в списку, на дошці й у картці; `status` — етап модуля чи розширення. */
export type Task = z.output<typeof taskShape> & {
  status: string
} & ExtensionValues

/**
 * Особиста задача (ADR-0114): без проекту, її бачить лише відповідальний. Задача без поля `projectId`
 * теж особиста: невідоме ховаємо, а не показуємо всім.
 */
export const isPersonalTask = (task: { readonly projectId?: string | null }) =>
  task.projectId == null

/**
 * Чи видно задачу людині після збереження (ADR-0039, ADR-0114): особисту — лише відповідальному,
 * решту — за правом на перегляд (`own` — лише свої). Так форма знає, що задачу передали.
 */
export function isTaskVisibleTo(
  task: Pick<Task, "projectId" | "responsibleId">,
  userId: string | undefined,
  readScope: "all" | "own" | null,
): boolean {
  // Бекенд без поля відповідального записів не передає: задача лишається видимою.
  if (task.responsibleId === undefined) return readScope !== null
  const isMine = task.responsibleId === userId
  if (isPersonalTask(task)) return isMine
  return readScope === "all" || (readScope === "own" && isMine)
}

/** Задача повторюється: сервер створить наступну, коли її закриють (ADR-0115). */
export const isRecurringTask = (task: {
  readonly recurrence?: Recurrence | null
}) => task.recurrence != null
