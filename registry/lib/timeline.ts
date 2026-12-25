/**
 * Стрічка запису (PF05, UI01, ADR-0053): нотатки й повідомлення, зміни полів, файли, підписники й
 * заплановані дії одного запису.
 *
 * Контракт (під `/api/v1`). Кожен запит потребує лише `<ресурс>:read`: писати може кожен, хто бачить
 * запис, змінювати сам запис для цього не треба. Запис, якого людина не бачить, — 404.
 * - `GET /<ресурс>/<id>/timeline?kind=&page=&perPage=` → { data, total }, новіші першими. Зміни полів,
 *   завершені дії й події проекту пише сам сервер.
 * - `POST /<ресурс>/<id>/timeline` { requestId, kind: "note" | "message", body } → запис, 201. Нотатку
 *   бачить лише команда, повідомлення йде назовні, надсилає його сервер проекту й сам вибирає отримувача:
 *   запис приходить зі станом `queued`, далі сервер шле подію. Згаданих і підписників сповіщає сервер.
 * - `requestId` робить запит ідемпотентним: той самий ключ повертає той самий запис, тож загублена
 *   відповідь не надсилає лист двічі. Клієнт міняє ключ, лише коли змінився сам текст чи вид; той самий
 *   ключ з іншим тілом — 409 `request_id_reused` (ADR-0111).
 * - `PATCH /<ресурс>/<id>/timeline/<entryId>` { version, body } → нотатка; чужа версія — 409 із
 *   `current`. Повідомлення вже пішло, зміни полів пише сервер: їх не змінюють.
 * - `DELETE /<ресурс>/<id>/timeline/<entryId>` → 204: нотатка чи файл.
 * - `POST /<ресурс>/<id>/timeline/<entryId>/resend` без тіла → той самий запис, 200 (ADR-0128): вихідне
 *   повідомлення зі станом `failed` стає `queued`, і сервер надсилає його знову тому самому отримувачу. Для
 *   `queued` і `sent` сервер нічого не шле й повертає запис як є: друге натискання чи колега поруч не надішлють
 *   листа двічі, тож ключа повтору немає. Нотатка, вхідне чи чужий запис — 404.
 * - `POST /<ресурс>/<id>/files` multipart (`requestId`, `file`) → запис `file`, 201. `url` у файлі —
 *   абсолютна адреса `http(s)`, що відкривається без заголовків і живе довше за відкриту картку: стрічка
 *   з каналом не перечитується сама. Відносну адресу кіт не показує посиланням. Файл сервер віддає з
 *   окремого походження без cookie застосунку або з `Content-Disposition: attachment`, `nosniff` і
 *   `Content-Security-Policy: sandbox`, тип визначає за вмістом (ADR-0081): інакше `.html` чи `.svg` зі
 *   скриптом діє із сесією того, хто його відкрив.
 * - `GET /<ресурс>/<id>/followers` → { data }; `PUT`, `DELETE /<ресурс>/<id>/followers/<userId>` → 204,
 *   обидва ідемпотентні.
 * - `GET /<ресурс>/<id>/activities` → { data }: лише відкриті дії, найближчий термін першим.
 * - `POST /<ресурс>/<id>/activities` { requestId, type, title, dueDate, assigneeId } → дія, 201.
 * - `PATCH /<ресурс>/<id>/activities/<activityId>` { version, ... } → дія; `status: "done"` чи
 *   `"cancelled"` закриває її й дописує запис `activity` у стрічку. Чужа версія — 409 із `current`.
 * - `GET /me/activities?dueFrom=&dueTo=&page=&perPage=` → { data, total }: відкриті дії людини, що ввійшла,
 *   через усі записи, які вона бачить, найближчий термін першим. `perPage` до 100. Рядок — дія, разом з `assignee`,
 *   і `record: { resource, id, title? }`. `dueFrom` і `dueTo` — календарні дати включно: який сьогодні день у
 *   людини, рахує клієнт. Змінюють дію адреси її запису, окремих адрес запису тут немає (модуль N1, ADR-0054).
 * - Подія `<ресурс>.timeline` каналу реального часу (ADR-0051) обов'язкова, щойно канал є: опитування
 *   тоді вимкнено. З `id` — перечитати стрічку цього запису, без `id` — усі стрічки ресурсу.
 * - Запит, що не дочекався відповіді, міг дійти. Повтор `PATCH` дасть 409, `DELETE` дасть 404: кіт вважає
 *   виконаним 404 на видаленні й 409 із тим самим текстом нотатки.
 * - `deniedActions` на нотатці, файлі й дії — як на записі (ADR-0037): `{ update: "own" }`.
 * - Сервер проекту перевіряє `body` за ADR-0052: межі глибини й довжини, кожен `id` згадки, ім'я з
 *   довідника. Текст, який іде назовні, будує сам і екранує.
 *
 * Запис невідомого виду (новіша версія сервера, подія проекту) стає `other`: стрічка показує його `text`,
 * а не падає цілком. Те саме із записом, що не пройшов схему. Зіпсоване другорядне поле зникає, запис
 * лишається. Рядок без `id` чи з датою, яку не прочитати, випадає зі списку: показ дати кинув би виняток.
 * Не пройшов жоден рядок — це вже інший контракт, і людина бачить помилку, а не порожню стрічку.
 * `id` нотаток і файлів спільний: `DELETE` адресує запис лише за ним. Зміни полів і події можуть мати
 * ті самі `id`: журнал часто живе в іншій таблиці.
 */
import { z } from "zod"

import type { ApiClient } from "@/registry/lib/api"
import { auditEventSchema } from "@/registry/lib/audit"
import { isCalendarDate } from "@/registry/lib/dates"
import { callEndpoint, type EndpointMap } from "@/registry/lib/endpoints"
import {
  richTextSchema,
  toRichText,
  type RichTextDoc,
} from "@/registry/lib/rich-text"

/** Ресурс сценаріїв моків. */
export const TIMELINE_SCENARIO_RESOURCE = "timeline"
/** Записів на сторінку стрічки. */
export const TIMELINE_PER_PAGE = 20
/** Стеля `perPage` у контракті: більше сервер не віддасть, і рахунок сторінок розійшовся б. */
export const TIMELINE_MAX_PER_PAGE = 100
/** Опитування, коли каналу реального часу немає. */
export const TIMELINE_POLL_MS = 60_000
/** Найбільший файл за замовчуванням; сервер проекту має свою межу. */
export const TIMELINE_MAX_FILE_BYTES = 25 * 1024 * 1024
/** Зависле читання не тримає опитування й дію, що чекає перечитування. */
export const TIMELINE_READ_TIMEOUT_MS = 30_000
/** Скільки чекати запис: тайм-аут не означає «не збережено», повтор іде з тим самим `requestId`. */
export const TIMELINE_WRITE_TIMEOUT_MS = 30_000
export const TIMELINE_UPLOAD_TIMEOUT_MS = 120_000
/** Найповільніший канал, на якому файл ще має дійти. */
const TIMELINE_UPLOAD_MIN_BYTES_PER_SECOND = 64 * 1024

/** Тайм-аут файла росте з розміром: великий файл на слабкому каналі інакше не дійде ніколи. */
export const timelineUploadTimeoutMs = (bytes: number) =>
  Math.max(
    TIMELINE_UPLOAD_TIMEOUT_MS,
    Math.ceil((bytes / TIMELINE_UPLOAD_MIN_BYTES_PER_SECOND) * 1_000),
  )

export const timelineEventType = (resource: string) => `${resource}.timeline`

/** Який запис і якого ресурсу. */
export interface TimelineTarget {
  readonly resource: string
  readonly id: string
}

/* --------------------------------- Схеми --------------------------------- */

export const TIMELINE_POST_KINDS = ["note", "message"] as const
export type TimelinePostKind = (typeof TIMELINE_POST_KINDS)[number]

/** Вибір у стрічці; `all` — без фільтра. */
export const TIMELINE_FILTERS = [
  "all",
  "note",
  "message",
  "change",
  "file",
] as const
export type TimelineFilter = (typeof TIMELINE_FILTERS)[number]

/** Види дій кіта; сервер може мати свої, тоді підпис — сам `type`. */
export const TIMELINE_ACTIVITY_TYPES = [
  "call",
  "meeting",
  "email",
  "task",
] as const

const deniedActionsSchema = z
  .record(z.string(), z.string())
  .optional()
  .catch(undefined)
const optionalTextSchema = z.string().optional().catch(undefined)
/** Дату показує `lib/format`, а він на нечитабельному значенні кидає виняток. */
const timestampSchema = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)))

/**
 * Зіпсований рядок випадає, а не забирає решту списку; якщо не вижив жоден, це помилка, а не «порожньо».
 * Відсів стоїть перед масивом зі схемою рядка, тож опис відповіді (довідник API) називає поля рядка.
 */
const rowsOf = <T extends z.ZodType>(schema: T) =>
  z.preprocess((rows, context) => {
    if (!Array.isArray(rows)) return rows
    const valid = (rows as unknown[]).filter(
      (row) => schema.safeParse(row).success,
    )
    if (rows.length && !valid.length)
      context.addIssue({ code: "custom", message: "No valid rows" })
    return valid
  }, z.array(schema))

export const timelinePersonSchema = z.object({
  id: z.string(),
  name: z.string(),
})
export type TimelinePerson = z.infer<typeof timelinePersonSchema>

export const timelineFileSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Розмір у байтах. */
  size: z.number().int().min(0),
  type: optionalTextSchema,
  /** Підписана адреса: перевіряє `safeLinkHref`, сервер міг покласти що завгодно. */
  url: z.string(),
})
export type TimelineFile = z.infer<typeof timelineFileSchema>

const entryBase = {
  id: z.string(),
  at: timestampSchema,
  /** Хто написав; без `id` — клієнт ззовні чи система. Автора могли видалити. */
  author: z
    .object({ id: z.string().optional(), name: z.string() })
    .catch({ name: "" }),
}

const noteSchema = z.object({
  ...entryBase,
  kind: z.literal("note"),
  body: richTextSchema,
  version: z.number().int().min(1),
  editedAt: optionalTextSchema,
  deniedActions: deniedActionsSchema,
})

const messageSchema = z.object({
  ...entryBase,
  kind: z.literal("message"),
  body: richTextSchema,
  direction: z.enum(["outgoing", "incoming"]),
  /** Стан вихідного: надсилає сервер, тому стан може змінитись після відповіді. */
  status: z.enum(["queued", "sent", "failed"]).optional().catch(undefined),
  /** Кому пішло чи від кого прийшло. */
  party: optionalTextSchema,
})

const changeSchema = z.object({
  ...entryBase,
  kind: z.literal("change"),
  changes: auditEventSchema.shape.changes.unwrap(),
})

const fileEntrySchema = z.object({
  ...entryBase,
  kind: z.literal("file"),
  file: timelineFileSchema,
  deniedActions: deniedActionsSchema,
})

const closedActivitySchema = z.object({
  ...entryBase,
  kind: z.literal("activity"),
  activity: z.object({
    type: z.string(),
    title: z.string(),
    status: z.enum(["done", "cancelled"]),
  }),
})

const otherSchema = z
  .object({ ...entryBase, text: z.string().optional() })
  .transform((entry) => ({ ...entry, kind: "other" as const }))

export const timelineEntrySchema = z.union([
  z.discriminatedUnion("kind", [
    noteSchema,
    messageSchema,
    changeSchema,
    fileEntrySchema,
    closedActivitySchema,
  ]),
  otherSchema,
])
export type TimelineEntry = z.output<typeof timelineEntrySchema>
export type TimelineNote = z.output<typeof noteSchema>

const timelinePageSchema = z.object({
  data: rowsOf(timelineEntrySchema),
  total: z.number().int().min(0),
})
export type TimelinePage = z.output<typeof timelinePageSchema>

export const timelineActivitySchema = z.object({
  id: z.string(),
  version: z.number().int().min(1),
  type: z.string(),
  title: z.string(),
  /** Календарна дата "2026-11-02": дія має день, а не хвилину. */
  dueDate: z.string().refine(isCalendarDate),
  assignee: timelinePersonSchema,
  deniedActions: deniedActionsSchema,
})
export type TimelineActivity = z.output<typeof timelineActivitySchema>

/** Рядок «Моїх справ»: дія й запис, до якого вона належить. */
export const timelineMyActivitySchema = timelineActivitySchema.extend({
  record: z.object({
    resource: z.string(),
    id: z.string(),
    title: optionalTextSchema,
  }),
})
export type TimelineMyActivity = z.output<typeof timelineMyActivitySchema>

const myActivitiesPageSchema = z.object({
  data: rowsOf(timelineMyActivitySchema),
  total: z.number().int().min(0),
})
export type TimelineMyActivitiesPage = z.output<typeof myActivitiesPageSchema>

/** Межі терміну «Моїх справ»: календарні дати включно. */
export interface TimelineDueRange {
  readonly dueFrom?: string
  readonly dueTo?: string
}

export const timelineActivityInputSchema = z.object({
  type: z.string().min(1),
  title: z.string().trim().min(1),
  dueDate: z.string().min(1),
  assigneeId: z.string().min(1),
})
export type TimelineActivityInput = z.output<typeof timelineActivityInputSchema>

/** Зміна дії: поля форми чи закриття. */
export type TimelineActivityPatch = Partial<TimelineActivityInput> & {
  readonly version: number
  readonly status?: "done" | "cancelled"
}

const followersSchema = z.object({ data: rowsOf(timelinePersonSchema) })
const activitiesSchema = z.object({ data: rowsOf(timelineActivitySchema) })

const versionSchema = z.number().int().min(1)
const requestIdSchema = z.string().min(1)
// Клієнт надсилає документ; рядок старих записів і чужий документ `richTextSchema` приймає лише на
// читанні. Вміст на виході чистить `toRichText`, тож сервер, що розбирає тіло цією схемою, отримує
// безпечний документ. Приведення стосується лише типу входу: інтерфейс `RichTextDoc` із `readonly` не
// збігається з типом входу відкритого об'єкта.
const richTextBodySchema = z
  .looseObject({ type: z.literal("doc"), content: z.array(z.unknown()) })
  .transform(toRichText) as unknown as z.ZodType<RichTextDoc, RichTextDoc>

/** Тіло `POST …/timeline`: нотатка чи повідомлення; `requestId` — ключ повтору. */
export const timelinePostSchema = z.object({
  requestId: requestIdSchema,
  kind: z.enum(TIMELINE_POST_KINDS),
  body: richTextBodySchema,
})
/** Тіло `PATCH …/timeline/:entryId`: новий текст нотатки й версія, яку бачила людина. */
export const timelineNoteChangesSchema = z.object({
  version: versionSchema,
  body: richTextBodySchema,
})
/** Тіло `POST …/activities`. */
export const timelineActivityCreateSchema = timelineActivityInputSchema.extend({
  requestId: requestIdSchema,
})
/** Тіло `PATCH …/activities/:activityId`: поля форми чи закриття. */
export const timelineActivityPatchSchema = timelineActivityInputSchema
  .partial()
  .extend({
    version: versionSchema,
    status: z.enum(["done", "cancelled"]).optional(),
  })

const TIMELINE_RECORD = "/:resource/:id"
const TIMELINE_NORM = "ADR-0053"

/** Адреси стрічки запису (перелік — ADR-0109); `:resource` і `:id` — запис, чию стрічку читають. */
export const TIMELINE_ENDPOINTS = {
  list: {
    method: "GET",
    path: `${TIMELINE_RECORD}/timeline`,
    response: timelinePageSchema,
    norm: TIMELINE_NORM,
  },
  post: {
    method: "POST",
    path: `${TIMELINE_RECORD}/timeline`,
    request: timelinePostSchema,
    response: timelineEntrySchema,
    norm: TIMELINE_NORM,
  },
  updateNote: {
    method: "PATCH",
    path: `${TIMELINE_RECORD}/timeline/:entryId`,
    request: timelineNoteChangesSchema,
    response: timelineEntrySchema,
    norm: TIMELINE_NORM,
  },
  remove: {
    method: "DELETE",
    path: `${TIMELINE_RECORD}/timeline/:entryId`,
    norm: TIMELINE_NORM,
  },
  resend: {
    method: "POST",
    path: `${TIMELINE_RECORD}/timeline/:entryId/resend`,
    response: timelineEntrySchema,
    norm: "ADR-0128",
    errors: ["forbidden", "not_found"],
  },
  uploadFile: {
    method: "POST",
    path: `${TIMELINE_RECORD}/files`,
    form: ["requestId", "file"],
    response: timelineEntrySchema,
    norm: TIMELINE_NORM,
  },
  followers: {
    method: "GET",
    path: `${TIMELINE_RECORD}/followers`,
    response: followersSchema,
    norm: TIMELINE_NORM,
  },
  follow: {
    method: "PUT",
    path: `${TIMELINE_RECORD}/followers/:userId`,
    norm: TIMELINE_NORM,
  },
  unfollow: {
    method: "DELETE",
    path: `${TIMELINE_RECORD}/followers/:userId`,
    norm: TIMELINE_NORM,
  },
  activities: {
    method: "GET",
    path: `${TIMELINE_RECORD}/activities`,
    response: activitiesSchema,
    norm: TIMELINE_NORM,
  },
  addActivity: {
    method: "POST",
    path: `${TIMELINE_RECORD}/activities`,
    request: timelineActivityCreateSchema,
    response: timelineActivitySchema,
    norm: TIMELINE_NORM,
  },
  updateActivity: {
    method: "PATCH",
    path: `${TIMELINE_RECORD}/activities/:activityId`,
    request: timelineActivityPatchSchema,
    response: timelineActivitySchema,
    norm: TIMELINE_NORM,
  },
  myActivities: {
    method: "GET",
    path: "/me/activities",
    response: myActivitiesPageSchema,
    norm: "ADR-0054",
  },
} as const satisfies EndpointMap

/* --------------------------------- Чисті функції --------------------------------- */

export const timelineEntryKey = ({ kind, id }: TimelineEntry) => `${kind}/${id}`

/**
 * Записи всіх сторінок без повторів: новий запис зсуває сторінки, тож останній рядок попередньої
 * сторінки може прийти ще раз на наступній.
 */
export function timelineEntriesOf(
  pages: readonly TimelinePage[],
): TimelineEntry[] {
  const seen = new Set<string>()
  return pages
    .flatMap((page) => page.data)
    .filter((entry) => {
      const key = timelineEntryKey(entry)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
}

/* -------------------------------- Клієнт API -------------------------------- */

export interface TimelineApi {
  list: (
    target: TimelineTarget,
    filter: TimelineFilter,
    page: number,
    perPage: number,
    signal?: AbortSignal,
  ) => Promise<TimelinePage>
  post: (
    target: TimelineTarget,
    input: { requestId: string; kind: TimelinePostKind; body: RichTextDoc },
  ) => Promise<TimelineEntry>
  updateNote: (
    target: TimelineTarget,
    entryId: string,
    input: { version: number; body: RichTextDoc },
  ) => Promise<TimelineEntry>
  remove: (target: TimelineTarget, entryId: string) => Promise<void>
  /** Ще раз надіслати повідомлення, що не пішло; надіслане вдруге не йде. */
  resend: (target: TimelineTarget, entryId: string) => Promise<TimelineEntry>
  uploadFile: (
    target: TimelineTarget,
    file: File,
    requestId: string,
  ) => Promise<TimelineEntry>
  followers: (
    target: TimelineTarget,
    signal?: AbortSignal,
  ) => Promise<TimelinePerson[]>
  follow: (target: TimelineTarget, userId: string) => Promise<void>
  unfollow: (target: TimelineTarget, userId: string) => Promise<void>
  activities: (
    target: TimelineTarget,
    signal?: AbortSignal,
  ) => Promise<TimelineActivity[]>
  addActivity: (
    target: TimelineTarget,
    input: TimelineActivityInput & { requestId: string },
  ) => Promise<TimelineActivity>
  updateActivity: (
    target: TimelineTarget,
    activityId: string,
    patch: TimelineActivityPatch,
  ) => Promise<TimelineActivity>
  myActivities: (
    range: TimelineDueRange,
    page: number,
    perPage: number,
    signal?: AbortSignal,
  ) => Promise<TimelineMyActivitiesPage>
}

/** Параметри шляху запису, чию стрічку читають. */
const recordOf = ({ resource, id }: TimelineTarget) => ({ resource, id })

const READ = { timeoutMs: TIMELINE_READ_TIMEOUT_MS, background: true } as const
const WRITE = { timeoutMs: TIMELINE_WRITE_TIMEOUT_MS } as const

/**
 * Читання стрічки — фонові запити: відкрита картка, що опитує чи перечитує за подією, не продовжує
 * сесію (ADR-0014), а причину запиту `queryFn` не знає, тож фонові й дії людини. Запис — звичайні запити.
 */
export function createTimelineApi(client: ApiClient): TimelineApi {
  return {
    list: (target, filter, page, perPage, signal) =>
      callEndpoint(client, TIMELINE_ENDPOINTS.list, {
        ...READ,
        params: recordOf(target),
        signal,
        query: {
          ...(filter === "all" ? {} : { kind: filter }),
          page: String(page),
          perPage: String(perPage),
        },
      }),
    post: (target, input) =>
      callEndpoint(client, TIMELINE_ENDPOINTS.post, {
        ...WRITE,
        params: recordOf(target),
        body: input,
      }),
    updateNote: (target, entryId, input) =>
      callEndpoint(client, TIMELINE_ENDPOINTS.updateNote, {
        ...WRITE,
        params: { ...recordOf(target), entryId },
        body: input,
      }),
    async remove(target, entryId) {
      await callEndpoint(client, TIMELINE_ENDPOINTS.remove, {
        ...WRITE,
        params: { ...recordOf(target), entryId },
      })
    },
    resend: (target, entryId) =>
      callEndpoint(client, TIMELINE_ENDPOINTS.resend, {
        ...WRITE,
        params: { ...recordOf(target), entryId },
      }),
    uploadFile(target, file, requestId) {
      const body = new FormData()
      // Ключ перед файлом: сервер, що читає форму потоком, відхилить дубль до тіла файла.
      body.set("requestId", requestId)
      body.set("file", file)
      return callEndpoint(client, TIMELINE_ENDPOINTS.uploadFile, {
        params: recordOf(target),
        body,
        timeoutMs: timelineUploadTimeoutMs(file.size),
      })
    },
    async followers(target, signal) {
      const { data } = await callEndpoint(
        client,
        TIMELINE_ENDPOINTS.followers,
        {
          ...READ,
          params: recordOf(target),
          signal,
        },
      )
      return data
    },
    async follow(target, userId) {
      await callEndpoint(client, TIMELINE_ENDPOINTS.follow, {
        ...WRITE,
        params: { ...recordOf(target), userId },
      })
    },
    async unfollow(target, userId) {
      await callEndpoint(client, TIMELINE_ENDPOINTS.unfollow, {
        ...WRITE,
        params: { ...recordOf(target), userId },
      })
    },
    async activities(target, signal) {
      const { data } = await callEndpoint(
        client,
        TIMELINE_ENDPOINTS.activities,
        {
          ...READ,
          params: recordOf(target),
          signal,
        },
      )
      return data
    },
    addActivity: (target, input) =>
      callEndpoint(client, TIMELINE_ENDPOINTS.addActivity, {
        ...WRITE,
        params: recordOf(target),
        body: input,
      }),
    updateActivity: (target, activityId, patch) =>
      callEndpoint(client, TIMELINE_ENDPOINTS.updateActivity, {
        ...WRITE,
        params: { ...recordOf(target), activityId },
        body: patch,
      }),
    myActivities: (range, page, perPage, signal) =>
      callEndpoint(client, TIMELINE_ENDPOINTS.myActivities, {
        ...READ,
        signal,
        query: { ...range, page: String(page), perPage: String(perPage) },
      }),
  }
}

/**
 * Ключі кешу починаються з ресурсу, як у ra-core: подія `<ресурс>.updated` і перечитування після обриву
 * оновлюють стрічку самі (`syncRealtimeCache`), нова зміна поля з'являється без своєї події.
 */
export const timelineQueryKey = ({ resource, id }: TimelineTarget) =>
  [resource, "timeline", id] as const

/** Ключ «Моїх справ»: дії приходять з усіх ресурсів, тож ключ не починається з ресурсу. */
export const TIMELINE_MY_ACTIVITIES_KEY = ["timeline", "my-activities"] as const
