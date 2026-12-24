/**
 * Мок-сервер на MSW за контрактами erp-ui (ADR-0002, ADR-0003, ADR-0010): поводиться як бекенд,
 * щоб UI будувався й тестувався без нього. Підключається лише в розробці, демо й тестах.
 *
 * - `createPlatformHandlers` (lib/mock-auth) — усі способи входу, `/me`, вподобання PF11, а також
 *   фактори, сесії, журнал входів і «Увійти як…» (lib/mock-account), політика й доступ
 *   користувачів (lib/mock-admin), журнал аудиту, вебхуки й сповіщення (ADR-0013).
 * - `createResourceHandlers` — CRUD ресурсу з фільтрами, сортуванням, пагінацією, правами,
 *   версіями (409) і прив'язкою до компанії запиту (`X-Company-Id` за членством, права — у ній,
 *   запис іншої компанії — 404, A2c1), позначкою заборон на записі для того, хто питає
 *   (`deniedActions`, ADR-0037), «своїми» записами (`responsibleField`, ADR-0039: чужий на `read:own`
 *   — 404, на `update:own` — 403, правила — lib/mock-scope); кожна зміна — у журнал аудиту
 *   (lib/mock-audit) і на шину подій (вебхуки, lib/mock-webhooks). `db.select` і `db.patch` —
 *   для масових дій фоновою задачею (lib/mock-jobs, ADR-0018). `pins` — закріплення записів
 *   (lib/mock-lists, ADR-0024). Фільтри, сортування, унікальні поля й обгортки доступу —
 *   lib/mock-records.
 * - Основа (lib/mock-server) — сесія з ковзним терміном, «надіслані» SMS і листи, сценарії.
 * - Кожен обробник ресурсу поважає сценарій із lib/mock-scenarios.
 * - Мок сам перевіряє права, як справжній сервер (SPEC: приховування в UI — лише косметика).
 */
import type { HttpHandler, HttpResponseResolver } from "msw/http"
import type { z } from "zod"

import {
  API_PREFIX,
  fromSearchParams,
  type FilterValue,
  type SortField,
} from "@/registry/lib/api"
import type { Endpoint } from "@/registry/lib/endpoints"
import type { LocalizedText } from "@/registry/lib/localized-text"
import type { MockAccountSeed } from "@/registry/lib/mock-account"
import type { MockAuditEvent } from "@/registry/lib/mock-audit"
import { mockEndpoint } from "@/registry/lib/mock-endpoint"
import { createPinHandlers, mockPinStore } from "@/registry/lib/mock-lists"
import { mockRequestPermissions } from "@/registry/lib/mock-company-roles"
import {
  duplicateFields,
  fieldErrors,
  filterMockRecords,
  invalidListParams,
  mockListFields,
  mockResourceAccess,
  sortMockRecords,
  uniqueGroup,
  withCompany,
  type MockRecord,
  type MockUniqueKey,
} from "@/registry/lib/mock-records"
import { withMockResponsible } from "@/registry/lib/mock-responsible"
import {
  mockChangeLog,
  type MockAuditValues,
} from "@/registry/lib/mock-resource-audit"
import { scenarioFor } from "@/registry/lib/mock-scenarios"
import {
  connectTrash,
  withoutTrashSeeds,
  type MockResourceTrash,
} from "@/registry/lib/mock-trash"
import {
  createPlatformHandlers,
  DEFAULT_MOCK_METHODS,
  type MockInvite,
  type PlatformMockOptions,
} from "@/registry/lib/mock-auth"
import {
  applyScenario,
  currentMockUser,
  errorResponse,
  getMockSession,
  json,
  noContent,
  signInMock,
  subscribeMockEvents,
  subscribeMockMessages,
  type MockMessage,
  type MockUser,
} from "@/registry/lib/mock-server"
import {
  inMockCompany,
  mockGrantsRecords,
  mockSeesRecord,
  withMockDeniedActions,
  type MockDeniedRule,
  type MockRecordAccess,
} from "@/registry/lib/mock-scope"
import { pinnedFirst } from "@/registry/lib/pins"
import { RESOURCE_ENDPOINTS } from "@/registry/lib/resource-endpoints"

// erp-ui: окремі import + export, бо shadcn CLI хибно переписує шляхи в `export … from`.
export {
  createPlatformHandlers,
  currentMockUser,
  DEFAULT_MOCK_METHODS,
  errorResponse,
  filterMockRecords,
  signInMock,
  sortMockRecords,
  subscribeMockEvents,
  subscribeMockMessages,
}
export type {
  MockAccountSeed,
  MockAuditEvent,
  MockInvite,
  MockMessage,
  MockRecord,
  MockUser,
  PlatformMockOptions,
}

/* ---------------------------------- Ресурси ---------------------------------- */

/** Їх веде сам мок: копія запису з ними в тілі — не помилка, значення однаково ставить сервер. */
const SERVER_MARKS = ["id", "version", "companyId", "pinned"] as const

export interface MockResourceOptions<T extends MockRecord> {
  /** Сегмент шляху й назва для сценаріїв і прав: "invoices". */
  resource: string
  /** Схема повного запису: перевіряє створення й зміни (422 з fieldErrors). */
  schema: z.ZodType<T>
  /** Початкові дані (fixtures) або функція, що їх створює: тоді — при першому запиті, без копії. */
  data: T[] | (() => T[])
  /** Поля для `q`. */
  searchFields?: (keyof T & string)[]
  /**
   * Поля, за якими список фільтрує, сортує й рахує суми: `mockListFields(схема шапки)`, коли `schema` —
   * перетворення й сама їх не називає (документ, організація). Без них така помилка в назві поля пройшла б
   * мовчки (ADR-0111, ADR-0126). Разом із `detailFields` і `serverFields` це й поля, які може мати тіло
   * `POST` і `PATCH`.
   */
  listFields?: ReadonlySet<string> | null
  baseUrl?: string
  /** Генератор id нових записів. */
  newId?: () => string
  /** Назва ресурсу для журналу аудиту: { uk: "Рахунки", en: "Invoices" }. */
  label?: LocalizedText
  /** Поле з назвою запису для журналу (за замовчуванням — перше з `searchFields`). */
  titleField?: keyof T & string
  /** Назви полів для «було → стало» в журналі. */
  fieldLabels?: Partial<Record<keyof T & string, LocalizedText>>
  /**
   * Поля картки понад рядок списку (рядки документа): `GET /<ресурс>/:id`, POST, PATCH і `current`
   * конфлікту 409 віддають запис із ними, список — ні (ADR-0019).
   */
  detail?: (record: T) => Record<string, unknown>
  /**
   * Вкладені колекції, що зберігаються разом із записом (адреси й рахунки організації, ADR-0028):
   * картка, POST, PATCH і `current` 409 віддають їх, список — ні. `PATCH` з колекцією замінює її
   * цілком; перевіряє її `schema`.
   */
  detailFields?: readonly (keyof T & string)[]
  /** Значення поля в «було → стало» журналу: вкладена колекція — рядками, а не JSON. */
  auditValue?: MockAuditValues<T>
  /**
   * Закріплення записів (ADR-0024): `PUT`/`DELETE /<ресурс>/:id/pin`, `pinned: true` у списку й
   * картці, закріплені — першим блоком списку.
   */
  pins?: boolean
  /**
   * Поля, значення яких не повторюються в компанії (назва сегмента): створення й зміна з тим самим
   * значенням, без урахування регістру й пробілів на краях, — 422 з кодом `duplicate` (ADR-0027).
   * Дивиться на всі записи компанії, зокрема невидимі на `read:own`. Кілька полів разом — списком
   * (`["currency", "date"]`), помилка тоді біля останнього.
   */
  unique?: readonly MockUniqueKey<T>[]
  /**
   * Поле відповідального з `id` людини (ADR-0039): «свої» записи для `<ресурс>:<дія>:own`, автор під
   * час створення, передача колезі. Без нього дія лише над своїми — 403.
   */
  responsibleField?: keyof T & string
  /** Свої заборони проекту на записі: зводяться з правилами кіта (`lib/mock-scope`). */
  deniedActions?: MockDeniedRule<T>
  /**
   * Особистий запис (ADR-0114: задача без проекту): бачить і змінює лише відповідальний
   * (`responsibleField`), хоч би які права має роль, решті — 404; журнал і шина — без назви й даних.
   */
  personal?: (record: T) => boolean
  /**
   * Після видалення (`DELETE` і `db.remove`): що ще змінює сервер. Видалена виправлена копія звільняє
   * перший документ (`releaseAmendedFrom` з lib/mock-transitions, ADR-0066).
   */
  afterDelete?: (record: T) => void
  /**
   * Кошик (PF16, ADR-0095, lib/mock-trash): `DELETE` і `db.remove` переносять запис у кошик `bin`,
   * відновлення повертає його з тим самим `id` і новою версією. Повтор унікального поля чи зайнятий
   * зв'язок (`canRestore`) — 409; `deleted` — записи засіву, що лежать у кошику з першого запиту.
   */
  trash?: MockResourceTrash<T>
  /**
   * Своя перевірка сервера перед записом із запиту (`POST`, `PATCH` після версії): помилки полів — 422.
   * `next` — запис зі змінами ще до схеми; дії сервера (`db.patch`, `db.insert`) її не проходять.
   * Закриті періоди (PF13): `validateWrite` з `createPeriodLockMocks(...).forResource(...)`.
   */
  validateWrite?: (
    next: Readonly<Record<string, unknown>>,
    write: MockWrite<T>,
  ) => Record<string, string> | undefined
  /**
   * Після запису з запиту (`POST`, `PATCH`, `DELETE`): що ще пише сервер. `next` — збережений запис,
   * для видалення — `undefined`. Закриті періоди: зміна за винятком — у журнал. Зміна самого запису тут
   * (`db.patch` поля з `serverFields`, наступна задача повтору) — у відповіді `POST` і `PATCH` з новою версією.
   */
  afterWrite?: (next: T | undefined, write: MockWrite<T>) => void
  /**
   * Поля, які веде лише сервер (зв'язки документів: `orderId` пропозиції): POST і PATCH із тіла запиту
   * їх не беруть, а дії сервера (`db.insert`, `db.patch`) — беруть.
   */
  serverFields?: readonly (keyof T & string)[]
  /** Записи не видаляють (довідники, ADR-0047): обробника `DELETE` немає, `db.remove` лишається для сервера. */
  permanent?: boolean
}

/** `db.insert` мок-ресурсу: `asServer` — запис створює сервер, а не людина з запиту. */
export interface MockInsertOptions {
  readonly asServer?: boolean
}

/** Хто й де пише запис із запиту: для `validateWrite` і `afterWrite`. */
export interface MockWrite<T> {
  readonly user: MockUser
  /** Компанія запиту (`null` — застосунок без компаній). */
  readonly companyId: string | null
  /** Запис до зміни: для створення його немає. */
  readonly previous?: T
}

/**
 * Записи мок-ресурсів за `id` — для журналу полів «запис із довідника» (ADR-0030). Ключ — ресурс:
 * останні створені обробники ресурсу (той самий `resource` з іншим `baseUrl`) заміняють попередні.
 */
const mockRecords = new Map<string, MockRecordSource>()

export interface MockRecordSource {
  readonly find: (id: string) => MockRecord | undefined
  readonly titleField?: string
}

/**
 * Записи мок-ресурсу, якого не будує `createResourceHandlers` (модуль зі своїми обробниками), — для
 * `mockRecordTitle`: журнал полів «запис із довідника» пише назву, а не `id`.
 */
export function registerMockRecords(
  resource: string,
  source: MockRecordSource,
): void {
  mockRecords.set(resource, source)
}

/**
 * Назва запису мок-ресурсу за `id` з поля `field` (без нього — `titleField` ресурсу):
 * `users`, `u-olena`, `name` → «Олена Коваль»; невідомий запис чи порожнє поле — `undefined`.
 */
export function mockRecordTitle(
  resource: string,
  id: string,
  field?: string,
): string | undefined {
  const source = mockRecords.get(resource)
  const key = field ?? source?.titleField
  const title = key ? source?.find(id)?.[key] : undefined
  if (typeof title === "number") return String(title)
  return typeof title === "string" && title ? title : undefined
}

/** Суми полів за всім фільтром (`sumOf`, ADR-0100): нечислові значення не рахуються. */
function mockSums(
  records: readonly MockRecord[],
  fields: readonly string[],
): Record<string, number> {
  return Object.fromEntries(
    fields.map((field) => [
      field,
      records.reduce((sum, record) => {
        const value = record[field]
        return typeof value === "number" ? sum + value : sum
      }, 0),
    ]),
  )
}

const validationError = (errors: Record<string, string>) =>
  errorResponse(422, {
    code: "validation",
    message: "Validation failed",
    fieldErrors: errors,
  })

export function createResourceHandlers<T extends MockRecord>({
  resource,
  schema,
  data,
  searchFields = [],
  // `null` для схеми-перетворення: невідомого поля такий ресурс не відхиляє (`mockListFields`).
  listFields = mockListFields(schema),
  baseUrl = API_PREFIX,
  newId = () => crypto.randomUUID(),
  label,
  titleField = searchFields[0],
  fieldLabels = {},
  detail,
  detailFields = [],
  auditValue,
  pins = false,
  unique = [],
  responsibleField,
  deniedActions,
  personal,
  afterDelete,
  trash,
  validateWrite,
  afterWrite,
  serverFields = [],
  permanent = false,
}: MockResourceOptions<T>) {
  // Особистий запис без відповідального не бачив би ніхто: це помилка опису ресурсу, а не запис.
  if (personal && !responsibleField)
    throw new Error(`${resource}: \`personal\` потребує \`responsibleField\``)
  // Позначку заборон (ADR-0037) і поля `serverFields` веде сервер: з тіла запиту їх не беремо.
  const serverOnly = new Set<string>(["deniedActions", ...serverFields])
  const fromClient = async (request: Request) =>
    Object.fromEntries(
      Object.entries((await request.json()) as Record<string, unknown>).filter(
        ([key]) => !serverOnly.has(key),
      ),
    )
  const seed = () =>
    typeof data === "function" ? data() : structuredClone(data)
  let stored: T[] | null = null
  const all = () => (stored ??= withoutTrashSeeds(resource, seed(), trash))
  /** Запис, яким його лишив `afterWrite`: сервер міг змінити його після запису з запиту. */
  const saved = (record: T) =>
    all().find(({ id }) => id === record.id) ?? record
  registerMockRecords(resource, {
    // Назву особистого запису журнал інших ресурсів не показує: лише `id` (ADR-0114).
    find: (id) => {
      const record = all().find((item) => item.id === id)
      return record && personal?.(record) ? undefined : record
    },
    titleField,
  })
  const replace = (next: T[]) => {
    stored = next
    sorted.clear()
  }
  /**
   * Відсортовані копії за сортуванням, доки дані не змінились: на 10 000 записів сортування —
   * найдорожче в запиті, а таблиця просить те саме сортування вікнами по 100 (ADR-0016).
   */
  const sorted = new Map<string, T[]>()
  const sortedBy = (sort: SortField[]) => {
    const key = JSON.stringify(sort)
    let result = sorted.get(key)
    if (!result) {
      result = sortMockRecords(all(), sort)
      sorted.set(key, result)
    }
    return result
  }
  const update = (index: number, record: T) => {
    all()[index] = record
    sorted.clear()
  }
  /** Записи, для яких сценарій conflict уже імітував чуже збереження. */
  const bumped = new Set<string>()
  /** Запис, яким його бачить картка. */
  // Поля самого запису (id, version) — головніші: деталі лише додають вкладене.
  const full = (record: T) =>
    detail ? { ...detail(record), ...record } : record
  const { accessOf, deniedBy, responsibleOf, responsibleErrors } =
    mockResourceAccess({
      resource,
      responsibleField,
      deniedActions,
      personal,
      full,
    })

  /**
   * Сценарій, сесія, компанія запиту й право в ній (A2c1): компанія (`null` — застосунок без
   * компаній) або відповідь-відмова.
   */
  async function guard(
    request: Request,
    action: string,
  ): Promise<
    | { user: MockUser; companyId: string | null; rules: MockRecordAccess<T> }
    | Response
  > {
    const early = await applyScenario(scenarioFor(resource))
    if (early) return early
    const user = currentMockUser(request)
    if (!user) {
      return errorResponse(401, {
        code: "unauthenticated",
        message: "Not signed in",
      })
    }
    const access = mockRequestPermissions(request, user)
    if (access instanceof Response) return access
    const rules = accessOf(user, access.permissions)
    if (!mockGrantsRecords(rules, action)) {
      return errorResponse(403, {
        code: "forbidden",
        message: `Missing permission ${resource}:${action}`,
      })
    }
    return { user, companyId: access.companyId, rules }
  }

  /** Запис компанії запиту (чи без компанії) за id; іншої компанії й чужий на `read:own` — як невідомий. */
  const findIn = (
    companyId: string | null,
    rules: MockRecordAccess<T>,
    id: unknown,
  ) =>
    all().find(
      (record) =>
        record.id === id &&
        inMockCompany(record.companyId, companyId) &&
        mockSeesRecord(rules, record),
    )

  /** Записи списку: компанія, видимі людині, пошук `q` і плоскі фільтри ADR-0002, у порядку `sort`. */
  const select = (
    filter: Record<string, FilterValue>,
    companyId: string | null,
    rules: MockRecordAccess<T> | undefined,
    sort: SortField[] = [],
  ): T[] =>
    filterMockRecords(
      sortedBy(sort).filter(
        (record) =>
          inMockCompany(record.companyId, companyId) &&
          (!rules || mockSeesRecord(rules, record)),
      ),
      filter,
      searchFields,
    )

  const notFound = () =>
    errorResponse(404, { code: "not_found", message: `${resource}: not found` })

  const pinStore = pins ? mockPinStore(resource) : null
  /** Закріплені поточним користувачем, у порядку закріплення. */
  const pinnedIds = () => {
    const userId = getMockSession()?.userId
    return pinStore && userId ? pinStore.ids(userId) : []
  }
  const withPin = (record: T, pinned: readonly string[]) =>
    pinned.includes(record.id) ? { ...record, pinned: true } : record
  /** Рядок списку: без вкладених колекцій (ADR-0019). */
  const listRow = (record: T): T => {
    if (!detailFields.length) return record
    const row = { ...record }
    for (const field of detailFields) delete row[field]
    return row
  }

  /** Зміна запису → журнал аудиту й шина подій (вебхуки, далі реальний час). */
  const changed = mockChangeLog({
    resource,
    label,
    titleField,
    fieldLabels,
    auditValue,
    personal,
  })

  /** Зміна запису без перевірки версії: схема, нова версія, журнал і подія; null — запису немає. */
  const patch = (
    id: string,
    changes: Record<string, unknown>,
  ): { record: T } | { fieldErrors: Record<string, string> } | null => {
    const index = all().findIndex((r) => r.id === id)
    const latest = all()[index]
    if (!latest) return null
    const next: Record<string, unknown> = {
      ...latest,
      ...changes,
      id: latest.id,
      version: latest.version + 1,
    }
    // Компанію, як `id` і `version`, задає сервер: зміна не переносить запис (ADR-0036).
    if ("companyId" in latest) next.companyId = latest.companyId
    else delete next.companyId
    const parsed = schema.safeParse(next)
    if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error, next) }
    const record = withCompany(parsed.data, latest.companyId)
    // Лише змінені поля: повтор, що вже є в даних, не блокує зміну інших полів запису.
    const invalid =
      duplicateFields(
        all(),
        record,
        unique.filter((key) =>
          uniqueGroup(key).some((field) => field in changes),
        ),
      ) ?? responsibleErrors(record, responsibleOf(latest))
    if (invalid) return { fieldErrors: invalid }
    update(index, record)
    changed("updated", record, latest)
    return { record }
  }

  /**
   * Новий запис без збереження: схема, унікальність, відповідальний. `asServer` — запис створює сам сервер
   * (наступна задача повтору): відповідальний як у тілі, без автора за замовчуванням і без перевірки передачі.
   */
  const prepare = (
    body: Record<string, unknown>,
    companyId: string | null,
    user: MockUser,
    { asServer = false }: MockInsertOptions = {},
  ): { record: T } | { fieldErrors: Record<string, string> } => {
    // Компанію, як `id` і `version`, задає сервер: запис — компанії запиту.
    const input = {
      ...(asServer ? body : withMockResponsible(body, responsibleField, user)),
      id: newId(),
      version: 1,
      companyId,
    }
    const parsed = schema.safeParse(input)
    if (!parsed.success)
      return { fieldErrors: fieldErrors(parsed.error, input) }
    const record = withCompany(parsed.data, companyId ?? undefined)
    const invalid =
      duplicateFields(all(), record, unique) ??
      (asServer ? undefined : responsibleErrors(record, user.id))
    return invalid ? { fieldErrors: invalid } : { record }
  }

  /** Видалити запис: закріплення, журнал і подія, зміни сервера після видалення (`afterDelete`). */
  const remove = (record: T) => {
    replace(all().filter((r) => r.id !== record.id))
    pinStore?.forget(record.id)
    trash?.bin.keep(resource, record)
    changed("deleted", record)
    afterDelete?.(record)
  }

  if (trash)
    connectTrash(resource, trash, {
      grants: (user, permissions) =>
        mockGrantsRecords(accessOf(user, permissions), "delete"),
      sees: (user, permissions, record) =>
        deniedBy(accessOf(user, permissions), record, "delete") === null,
      listRow,
      insert: (record) => {
        const records = all()
        if (
          records.some((r) => r.id === record.id) ||
          duplicateFields(records, record, unique)
        )
          return false
        replace([record, ...all()])
        changed("restored", record)
        return true
      },
      ensureSeeded: () => {
        all()
      },
    })

  /** Поля, які може мати тіло запису: решту сервер мовчки відкинув би (`lib/mock-endpoint`). */
  const bodyFields =
    listFields &&
    new Set([...listFields, ...detailFields, ...serverOnly, ...SERVER_MARKS])
  /** Обробник загальної адреси цього ресурсу. */
  const on = (endpoint: Endpoint, resolver: HttpResponseResolver) =>
    mockEndpoint(baseUrl, endpoint, resolver, { resource }, bodyFields)

  /** Записи не видаляють: відмова, а не запит повз мок на справжній сервер. */
  const refuseRemove = on(RESOURCE_ENDPOINTS.remove, async ({ request }) => {
    const access = await guard(request, "delete")
    return access instanceof Response ? access : notFound()
  })
  const removeHandler = on(
    RESOURCE_ENDPOINTS.remove,
    async ({ params, request }) => {
      const access = await guard(request, "delete")
      if (access instanceof Response) return access
      const removed = findIn(access.companyId, access.rules, params.id)
      if (!removed) return notFound()
      const denied = deniedBy(access.rules, removed, "delete")
      if (denied) return denied
      remove(removed)
      afterWrite?.(undefined, {
        user: access.user,
        companyId: access.companyId,
        previous: removed,
      })
      return noContent()
    },
  )

  const handlers: HttpHandler[] = [
    on(RESOURCE_ENDPOINTS.list, async ({ request }) => {
      const access = await guard(request, "read")
      if (access instanceof Response) return access
      const query = new URL(request.url).searchParams
      const invalid = invalidListParams(query, listFields)
      if (invalid) return invalid
      if (scenarioFor(resource) === "empty") return json({ data: [], total: 0 })
      const { page, perPage, sort, filter, sumOf } = fromSearchParams(query)
      const pinned = pinnedIds()
      const filtered = pinnedFirst(
        select(filter, access.companyId, access.rules, sort),
        pinned,
      )
      const start = (page - 1) * perPage
      return json({
        data: filtered
          .slice(start, start + perPage)
          .map((record) =>
            withMockDeniedActions(
              access.rules,
              record,
              withPin(listRow(record), pinned),
            ),
          ),
        total: filtered.length,
        ...(sumOf ? { sums: mockSums(filtered, sumOf) } : {}),
      })
    }),

    on(RESOURCE_ENDPOINTS.one, async ({ params, request }) => {
      const access = await guard(request, "read")
      if (access instanceof Response) return access
      const record = findIn(access.companyId, access.rules, params.id)
      return record
        ? json(
            withMockDeniedActions(
              access.rules,
              full(withPin(record, pinnedIds())),
            ),
          )
        : notFound()
    }),

    on(RESOURCE_ENDPOINTS.create, async ({ request }) => {
      const access = await guard(request, "create")
      if (access instanceof Response) return access
      const prepared = prepare(
        await fromClient(request),
        access.companyId,
        access.user,
      )
      if ("fieldErrors" in prepared)
        return validationError(prepared.fieldErrors)
      const { record } = prepared
      const write = { user: access.user, companyId: access.companyId }
      const refused = validateWrite?.(record, write)
      if (refused) return validationError(refused)
      replace([record, ...all()])
      changed("created", record)
      afterWrite?.(record, write)
      return json(withMockDeniedActions(access.rules, full(saved(record))), {
        status: 201,
      })
    }),

    on(RESOURCE_ENDPOINTS.update, async ({ params, request }) => {
      const access = await guard(request, "update")
      if (access instanceof Response) return access
      const current = findIn(access.companyId, access.rules, params.id)
      if (!current) return notFound()
      const denied = deniedBy(access.rules, current, "update")
      if (denied) return denied
      const index = all().indexOf(current)
      const { version, ...changes } = await fromClient(request)
      // Сценарій conflict імітує, що інший користувач зберіг запис перед нами — один раз
      // на запис, тож «Зберегти мої зміни» з новою версією після цього проходить.
      if (scenarioFor(resource) === "conflict" && !bumped.delete(current.id)) {
        bumped.add(current.id)
        update(index, { ...current, version: current.version + 1 })
      }
      const latest = all()[index] ?? current
      if (version !== latest.version) {
        return errorResponse(409, {
          code: "conflict",
          message: "Record was changed by someone else",
          current: withMockDeniedActions(access.rules, full(latest)),
        })
      }
      const write = {
        user: access.user,
        companyId: access.companyId,
        previous: latest,
      }
      const refused = validateWrite?.({ ...latest, ...changes }, write)
      if (refused) return validationError(refused)
      const result = patch(latest.id, changes)
      if (!result) return notFound()
      if ("fieldErrors" in result) return validationError(result.fieldErrors)
      afterWrite?.(result.record, write)
      return json(
        withMockDeniedActions(access.rules, full(saved(result.record))),
      )
    }),

    permanent ? refuseRemove : removeHandler,
    ...(pinStore
      ? createPinHandlers({
          baseUrl,
          resource,
          store: pinStore,
          guard: async (request) => {
            const access = await guard(request, "read")
            return access instanceof Response ? access : null
          },
          exists: (id, request) => {
            const user = currentMockUser(request)
            if (!user) return false
            const scoped = mockRequestPermissions(request, user)
            return (
              !(scoped instanceof Response) &&
              Boolean(
                findIn(
                  scoped.companyId,
                  accessOf(user, scoped.permissions),
                  id,
                ),
              )
            )
          },
        })
      : []),
  ]

  return {
    handlers,
    db: {
      /** Записи для прямих змін (події моку): кеш сортування скидається, зміна видна в списках. */
      all: () => {
        sorted.clear()
        return all()
      },
      /** Хто питає про записи ресурсу: його права й правила ресурсу (lib/mock-scope). */
      accessOf,
      /** Запис, яким його бачить картка: з полями `detail` (дії над записом, ADR-0057). */
      card: full,
      /** Записи компанії за фільтром; з `rules` — лише видимі людині, для відповіді клієнту. */
      select: (
        filter: Record<string, FilterValue>,
        companyId: string | null,
        rules?: MockRecordAccess<T>,
      ) => select(filter, companyId, rules),
      /** Зміна запису з новою версією, журналом і подією — як PATCH, але без перевірки версії. */
      patch,
      /** Видалення — як DELETE, без перевірки прав (масова дія перевіряє їх сама); false — запису немає. */
      remove: (id: string): boolean => {
        const record = all().find((r) => r.id === id)
        if (record) remove(record)
        return record !== undefined
      },
      /** Перевірити новий запис, нічого не зберігаючи: для `import/check`. */
      prepare,
      /**
       * Новий запис із журналом і подією — як POST (імпорт, lib/mock-imports); `asServer` — запис створює сервер
       * (наступна задача повтору, ADR-0115).
       */
      insert: (
        body: Record<string, unknown>,
        companyId: string | null,
        user: MockUser,
        options?: MockInsertOptions,
      ) => {
        const prepared = prepare(body, companyId, user, options)
        if ("record" in prepared) {
          replace([prepared.record, ...all()])
          changed("created", prepared.record)
        }
        return prepared
      },
      reset: () => {
        stored = null
        trash?.bin.forget(resource)
        sorted.clear()
        bumped.clear()
      },
    },
  }
}

/** Доступ до записів мок-ресурсу (`createResourceHandlers(...).db`). */
export type MockResourceDb<T extends MockRecord> = ReturnType<
  typeof createResourceHandlers<T>
>["db"]
