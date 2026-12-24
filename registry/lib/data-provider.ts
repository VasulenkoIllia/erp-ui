/**
 * dataProvider для ra-core під REST-конвенції erp-ui (ADR-0002).
 *
 * - Ресурс ra-core = сегмент шляху: "invoices" → `/api/v1/invoices`; інший шлях — `resourcePath`.
 * - getMany — `GET /<ресурс>?id=1&id=2`, добірка частинами по `GET_MANY_CHUNK_SIZE` (ADR-0111);
 *   getManyReference — фільтр `<target>=<id>`.
 * - update надсилає лише змінені поля + `version`: з `data` (версія, яку відкрила форма), інакше з
 *   `previousData`. Конфлікт → ApiError 409 із `current`; «зберегти мої зміни» — повтор із
 *   `version: current.version`.
 * - updateMany/deleteMany — запит на кожен запис.
 * - Суми списку за фільтром (колонка дошки, ADR-0100): `getList` з `meta.sumOf: ["amount"]` шле
 *   `sumOf=amount`, а `sums` відповіді повертає в `meta.sums` результату (`listSums`); сервер без сум їх
 *   не дає, і результат без `meta`. Власний провайдер, що сум не вміє, просто їх не повертає.
 * - Масові дії з частковою невдачею — фоновою задачею сервера (lib/jobs, ADR-0018): `startBulk`
 *   → `POST /<ресурс>/bulk/<дія>` (з причиною дії — `{ reason }` четвертим аргументом, ADR-0066), `getJob` → `GET /jobs/:id` (фоновий запит, відповідь
 *   перевіряється схемою, чекає до `JOB_POLL_TIMEOUT_MS`), `retryJob` → `POST /jobs/:id/retry`. У компонентах —
 *   `useDataProvider<ErpDataProvider>()`.
 * - Імпорт з файла (lib/imports, ADR-0049): `checkImport` → `POST /<ресурс>/import/check`,
 *   `startImport` → `POST /<ресурс>/import`.
 * - Закріплення й налаштування списку (ADR-0024): `setPinned` → `PUT`/`DELETE /<ресурс>/:id/pin`
 *   (lib/pins), `getListSettings`/`saveListSettings` → `GET`/`PATCH /me/list-settings/<ресурс>`
 *   (lib/list-settings; читання чекає до `LIST_SETTINGS_TIMEOUT_MS`). Провайдер, написаний
 *   повністю сам, а не обгорткою над цим (ADR-0021), має додати ці три методи.
 * - Блокування на час редагування (lib/edit-lock, ADR-0051): `getEditLock` → `GET`, `takeEditLock` →
 *   `PUT`, `releaseEditLock` → `DELETE /<ресурс>/<id>/lock`; те саме про власний провайдер.
 * - Дія над записом за графом переходів (lib/statuses, lib/document-lifecycle, ADR-0057):
 *   `runTransition` → `POST /<ресурс>/<id>/<дія>` з `{ version, reason? }`; відповідь — запис після дії
 *   або новий документ (`amend`, `reverse`); чекає до `TRANSITION_TIMEOUT_MS`. Те саме про власний провайдер.
 * - Потік документів (lib/document-links, ADR-0061): `getDocumentFlow` → `GET /<ресурс>/<id>/flow`,
 *   відповідь перевіряється схемою, чекає до `DOCUMENT_FLOW_TIMEOUT_MS`. Те саме про власний провайдер.
 */
import type {
  DataProvider,
  GetListParams,
  Identifier,
  RaRecord,
} from "@/registry/lib/ra-core"

import {
  listSumsSchema,
  RESERVED_LIST_PARAMS,
  toSearchParams,
  type ApiClient,
  type FilterValue,
  type ListSums,
  type SortField,
} from "@/registry/lib/api"
import { devWarnOnce, isDevBuild } from "@/registry/lib/dev-build"
import {
  TRANSITION_TIMEOUT_MS,
  type TransitionBody,
} from "@/registry/lib/document-lifecycle"
import {
  DOCUMENT_FLOW_TIMEOUT_MS,
  type DocumentFlow,
} from "@/registry/lib/document-links"
import {
  EDIT_LOCK_TIMEOUT_MS,
  type EditLockState,
} from "@/registry/lib/edit-lock"
import { callEndpoint, rawSegment } from "@/registry/lib/endpoints"
import {
  IMPORT_REQUEST_TIMEOUT_MS,
  type ImportCheck,
  type ImportRequest,
} from "@/registry/lib/imports"
import {
  JOB_POLL_TIMEOUT_MS,
  type BulkOptions,
  type BulkSelection,
  type Job,
  type JobStarted,
} from "@/registry/lib/jobs"
import {
  LIST_SETTINGS_TIMEOUT_MS,
  type ListSettings,
  type ListSettingsPatch,
} from "@/registry/lib/list-settings"
import {
  JOB_ENDPOINTS,
  LIST_SETTINGS_ENDPOINTS,
  RESOURCE_ENDPOINTS,
} from "@/registry/lib/resource-endpoints"

/** Методи масових дій поверх dataProvider ra-core (lib/jobs). */
export interface BulkDataProvider {
  startBulk: (
    resource: string,
    action: string,
    selection: BulkSelection,
    /** Причина дії, одна на всі записи; без неї в тілі немає `reason` (ADR-0066). */
    options?: BulkOptions,
  ) => Promise<JobStarted>
  getJob: (id: string, options?: { signal?: AbortSignal }) => Promise<Job>
  retryJob: (id: string) => Promise<JobStarted>
}
/** Закріплення записів і особисті налаштування списку (lib/pins, lib/list-settings; ADR-0024). */
export interface ListDataProvider {
  /** Закріпити запис угорі списку цього користувача чи відкріпити. */
  setPinned: (
    resource: string,
    id: Identifier,
    pinned: boolean,
  ) => Promise<void>
  getListSettings: (
    resource: string,
    options?: { signal?: AbortSignal },
  ) => Promise<ListSettings>
  saveListSettings: (
    resource: string,
    settings: ListSettingsPatch,
  ) => Promise<ListSettings>
}
/** Імпорт з файла (lib/imports, ADR-0049). */
export interface ImportDataProvider {
  /** Перевірка без запису: що станеться з кожним рядком. */
  checkImport: (
    resource: string,
    request: ImportRequest,
  ) => Promise<ImportCheck>
  /** Застосувати: фонова задача, той самий `requestId` — та сама задача. */
  startImport: (resource: string, request: ImportRequest) => Promise<JobStarted>
}
/** Хто редагує запис (lib/edit-lock, ADR-0051). */
export interface EditLockDataProvider {
  getEditLock: (
    resource: string,
    id: string,
    options?: { signal?: AbortSignal },
  ) => Promise<EditLockState>
  /** Взяти чи подовжити; у відповіді — той, хто тримає: я або інша людина, яка встигла раніше. */
  takeEditLock: (
    resource: string,
    id: string,
    options?: { background?: boolean },
  ) => Promise<EditLockState>
  releaseEditLock: (resource: string, id: string) => Promise<void>
}
/** Дії над записом за графом переходів (lib/statuses, lib/document-lifecycle; ADR-0057). */
export interface TransitionDataProvider {
  /** Запис після дії; для `amend` і `reverse` — новий документ. Помилки — ApiError (409 з `current`). */
  runTransition: (
    resource: string,
    id: Identifier,
    action: string,
    body: TransitionBody,
  ) => Promise<RaRecord>
}

/** Потік пов'язаних документів (lib/document-links, ADR-0061). */
export interface DocumentFlowDataProvider {
  getDocumentFlow: (
    resource: string,
    id: Identifier,
    options?: { signal?: AbortSignal },
  ) => Promise<DocumentFlow>
}

export type ErpDataProvider = DataProvider &
  BulkDataProvider &
  ListDataProvider &
  ImportDataProvider &
  EditLockDataProvider &
  TransitionDataProvider &
  DocumentFlowDataProvider

export interface DataProviderOptions {
  /** Ресурс ra-core → шлях API без префікса. */
  resourcePath?: (resource: string) => string
}

interface ListResponse {
  data: RaRecord[]
  total: number
  sums?: unknown
}

/** Поля, суми яких просить `getList` (`meta.sumOf`, ADR-0100); інше в `meta` — не суми. */
function sumFieldsOf(meta: unknown): string[] {
  const fields = (meta as { sumOf?: unknown } | undefined)?.sumOf
  return Array.isArray(fields)
    ? fields.filter((field): field is string => typeof field === "string")
    : []
}

/**
 * Суми з результату `getList` (`meta.sums`, ADR-0100): `undefined` — сервер їх не дав чи дав не числа
 * (тоді колонка дошки рахує суму сама, лише коли завантажено всі картки).
 */
export function listSums(meta: unknown): ListSums | undefined {
  const parsed = listSumsSchema.safeParse(
    (meta as { sums?: unknown } | undefined)?.sums,
  )
  return parsed.success ? parsed.data : undefined
}

function sortOf(params: GetListParams): SortField[] {
  const { field, order } = params.sort ?? { field: "", order: "ASC" }
  return field ? [{ field, order: order === "DESC" ? "desc" : "asc" }] : []
}

/**
 * Скільки `id` іде в один запит `getMany` (ADR-0111). Адреса зі 100 UUID — близько 4 КБ і проходить
 * межу рядка запиту звичайного сервера (8 КБ); з 500 — уже близько 20 КБ, і сервер відмовив би.
 */
export const GET_MANY_CHUNK_SIZE = 100

/** `id` добірки частинами: кожна — один запит списку з короткою адресою. */
function idChunks(ids: readonly string[]): string[][] {
  const chunks: string[][] = []
  for (let start = 0; start < ids.length; start += GET_MANY_CHUNK_SIZE)
    chunks.push(ids.slice(start, start + GET_MANY_CHUNK_SIZE))
  return chunks
}

/** Лише змінені поля: менше конфліктів і менший запит. */
export function changedFields(
  data: Record<string, unknown>,
  previous: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (!previous) return data
  return Object.fromEntries(
    Object.entries(data).filter(
      ([key, value]) =>
        key !== "id" &&
        key !== "version" &&
        JSON.stringify(value) !== JSON.stringify(previous[key]),
    ),
  )
}

export function createDataProvider(
  client: ApiClient,
  { resourcePath = (resource) => resource }: DataProviderOptions = {},
): ErpDataProvider {
  /** Шлях ресурсу — як є: `resourcePath` проекту може дати кілька сегментів. */
  const of = (resource: string) => rawSegment(resourcePath(resource))
  const record = (resource: string, id: Identifier) => ({
    resource: of(resource),
    id,
  })

  const list = async (
    resource: string,
    params: GetListParams,
    extraFilter: Record<string, FilterValue> = {},
  ) => {
    const filter = {
      ...(params.filter as Record<string, FilterValue>),
      ...extraFilter,
    }
    if (isDevBuild)
      for (const key of Object.keys(filter))
        if (RESERVED_LIST_PARAMS.has(key))
          devWarnOnce(
            `list-filter/${resource}/${key}`,
            `фільтр списку «${resource}» має поле «${key}»: це службовий параметр списку (ADR-0002), сервер прочитає його як сторінку, сортування чи суми. Назвіть поле фільтра інакше.`,
          )
    const query = toSearchParams({
      page: params.pagination?.page,
      perPage: params.pagination?.perPage,
      sort: sortOf(params),
      sumOf: sumFieldsOf(params.meta),
      filter,
    })
    return (await callEndpoint(client, RESOURCE_ENDPOINTS.list, {
      params: { resource: of(resource) },
      query,
      signal: params.signal,
    })) as ListResponse
  }

  const patch = async (resource: string, id: Identifier, body: unknown) =>
    (await callEndpoint(client, RESOURCE_ENDPOINTS.update, {
      params: record(resource, id),
      body,
    })) as RaRecord

  const remove = (resource: string, id: Identifier) =>
    callEndpoint(client, RESOURCE_ENDPOINTS.remove, {
      params: record(resource, id),
    })

  const provider: ErpDataProvider = {
    supportAbortSignal: true,

    getList: async (resource, params) => {
      const { data, total, sums } = await list(resource, params)
      return (
        sums === undefined ? { data, total } : { data, total, meta: { sums } }
      ) as never
    },

    getOne: async (resource, { id, signal }) => {
      const data = await callEndpoint(client, RESOURCE_ENDPOINTS.one, {
        params: record(resource, id),
        signal,
      })
      return { data } as never
    },

    getMany: async (resource, { ids, signal }) => {
      // Довгу адресу сервер може не прийняти, а сторінку понад межу відхиляє (ADR-0111): добірка йде частинами.
      const parts = await Promise.all(
        idChunks(ids.map(String)).map((chunk) =>
          list(
            resource,
            { pagination: { page: 1, perPage: chunk.length }, signal },
            { id: chunk },
          ),
        ),
      )
      return { data: parts.flatMap((part) => part.data) } as never
    },

    getManyReference: async (resource, params) => {
      const { data, total } = await list(resource, params, {
        [params.target]: String(params.id),
      })
      return { data, total } as never
    },

    create: async (resource, { data }) => {
      const created = await callEndpoint(client, RESOURCE_ENDPOINTS.create, {
        params: { resource: of(resource) },
        body: data,
      })
      return { data: created } as never
    },

    update: async (resource, { id, data, previousData }) => {
      const previous = previousData as Record<string, unknown> | undefined
      const updated = await patch(resource, id as Identifier, {
        ...changedFields(data as Record<string, unknown>, previous),
        version: (data as { version?: number }).version ?? previous?.version,
      })
      return { data: updated } as never
    },

    updateMany: async (resource, { ids, data }) => {
      const updated = await Promise.all(
        ids.map((id) => patch(resource, id, data)),
      )
      return { data: updated.map((item) => item.id) }
    },

    delete: async (resource, { id, previousData }) => {
      await remove(resource, id)
      return { data: previousData ?? { id } } as never
    },

    deleteMany: async (resource, { ids }) => {
      await Promise.all(ids.map((id) => remove(resource, id)))
      return { data: ids }
    },

    startBulk: (resource, action, selection, options = {}) =>
      callEndpoint(client, RESOURCE_ENDPOINTS.bulk, {
        params: { resource: of(resource), action },
        body:
          options.reason === undefined
            ? selection
            : { ...selection, reason: options.reason },
      }),

    getJob: (id, { signal } = {}) =>
      callEndpoint(client, JOB_ENDPOINTS.one, {
        params: { id },
        signal,
        background: true,
        timeoutMs: JOB_POLL_TIMEOUT_MS,
      }),

    retryJob: (id) =>
      callEndpoint(client, JOB_ENDPOINTS.retry, { params: { id } }),

    checkImport: (resource, request) =>
      callEndpoint(client, RESOURCE_ENDPOINTS.importCheck, {
        params: { resource: of(resource) },
        body: request,
        timeoutMs: IMPORT_REQUEST_TIMEOUT_MS,
      }),

    startImport: (resource, request) =>
      callEndpoint(client, RESOURCE_ENDPOINTS.importStart, {
        params: { resource: of(resource) },
        body: request,
        timeoutMs: IMPORT_REQUEST_TIMEOUT_MS,
      }),

    setPinned: async (resource, id, pinned) => {
      await callEndpoint(
        client,
        pinned ? RESOURCE_ENDPOINTS.pin : RESOURCE_ENDPOINTS.unpin,
        { params: record(resource, id) },
      )
    },

    getListSettings: (resource, { signal } = {}) =>
      callEndpoint(client, LIST_SETTINGS_ENDPOINTS.one, {
        params: { resource },
        signal,
        // Список чекає на налаштування: сервер, що мовчить, не тримає його в скелетоні.
        timeoutMs: LIST_SETTINGS_TIMEOUT_MS,
      }),

    saveListSettings: (resource, settings) =>
      callEndpoint(client, LIST_SETTINGS_ENDPOINTS.save, {
        params: { resource },
        body: settings,
      }),

    getEditLock: (resource, id, { signal } = {}) =>
      callEndpoint(client, RESOURCE_ENDPOINTS.editLock, {
        params: record(resource, id),
        signal,
        background: true,
        timeoutMs: EDIT_LOCK_TIMEOUT_MS,
      }),

    takeEditLock: (resource, id, { background } = {}) =>
      callEndpoint(client, RESOURCE_ENDPOINTS.takeEditLock, {
        params: record(resource, id),
        background,
        timeoutMs: EDIT_LOCK_TIMEOUT_MS,
      }),

    releaseEditLock: async (resource, id) => {
      await callEndpoint(client, RESOURCE_ENDPOINTS.releaseEditLock, {
        params: record(resource, id),
        timeoutMs: EDIT_LOCK_TIMEOUT_MS,
      })
    },

    runTransition: async (resource, id, action, body) =>
      (await callEndpoint(client, RESOURCE_ENDPOINTS.transition, {
        params: { ...record(resource, id), action },
        body,
        timeoutMs: TRANSITION_TIMEOUT_MS,
      })) as RaRecord,

    getDocumentFlow: (resource, id, { signal } = {}) =>
      callEndpoint(client, RESOURCE_ENDPOINTS.documentFlow, {
        params: record(resource, id),
        signal,
        timeoutMs: DOCUMENT_FLOW_TIMEOUT_MS,
      }),
  }
  return provider
}
