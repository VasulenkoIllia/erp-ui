/**
 * Перелік адрес API даними (ADR-0109): кожна адреса — запис із методом, шаблоном шляху, схемою тіла
 * запиту, схемою відповіді й рішенням, що її описує. Клієнт (`callEndpoint`) і моки (`mockEndpoint` з
 * `lib/mock-endpoint`) беруть метод і шлях із запису, тож адреса записана один раз.
 *
 * - Записи лежать поруч зі своїм клієнтом (`WEBHOOK_ENDPOINTS` у `lib/webhooks`), усі разом —
 *   `API_ENDPOINTS` у `lib/api-endpoints`; з них збирається довідник `docs/erp-ui/API.md`.
 * - Шлях — без префікса API (`/api/v1`), параметри — `:назва`: `/webhooks/:id/test`.
 * - `request` — схема JSON-тіла; тип тіла у `callEndpoint` береться з неї. `form` — частини
 *   `multipart/form-data`, коли тіло — файл.
 * - `response` — схема JSON-відповіді, якою клієнт перевіряє сервер. Без неї відповідь — 204 або тіло,
 *   якого кіт не читає. Загальні адреси ресурсів схеми не мають (її дає контракт модуля): там позначка
 *   `"record"`, `"list"` чи `"file"`.
 */
import type { z } from "zod"

import type { ApiClient, RequestOptions } from "@/registry/lib/api"
import type { ServerApiErrorCode } from "@/registry/lib/api-errors"

export type EndpointMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE"

/**
 * Тіло без власної схеми в переліку: `record` — запис ресурсу за схемою контракту модуля, `changes` —
 * змінені поля запису з `version`.
 */
export type EndpointRequestShape = "record" | "changes"

/** Відповідь без власної схеми: запис ресурсу, список `{ data, total }` чи файл. */
export type EndpointResponseShape = "record" | "list" | "file"

export interface Endpoint {
  readonly method: EndpointMethod
  /** Шаблон шляху без префікса API: `/webhooks/:id/test`. */
  readonly path: string
  readonly request?: z.ZodType | EndpointRequestShape
  /** Частини `multipart/form-data`, коли тіло — файл: `["requestId", "file"]`. */
  readonly form?: readonly string[]
  readonly response?: z.ZodType | EndpointResponseShape
  /** Рішення, що описує адресу: `ADR-0013`. */
  readonly norm: string
  /**
   * Хто звертається, крім людини з повною сесією (ADR-0126): `guest` — будь-хто без сесії (вхід, відновлення
   * доступу, перевірка запрошення); `signing-in` — людина між кроками входу, а без початого входу — 401. Без
   * поля адреса потребує повної сесії, інакше 401.
   */
  readonly access?: "guest" | "signing-in"
  /**
   * Коди відмов адреси (`lib/api-errors`) понад спільні для всіх 401, 429 і 5xx (ADR-0126); без поля — ще
   * не описано.
   */
  readonly errors?: readonly ServerApiErrorCode[]
}

export type EndpointMap = Readonly<Record<string, Endpoint>>

/** Сегмент шляху без кодування: шлях ресурсу з `resourcePath` провайдера може мати `/`. */
export interface RawSegment {
  readonly raw: string
}
export const rawSegment = (raw: string): RawSegment => ({ raw })

export type EndpointParamValue = string | number | RawSegment
export type EndpointParams = Readonly<Record<string, EndpointParamValue>>

const PATH_PARAM = /:([A-Za-z][A-Za-z0-9]*)/g
const UNUSABLE_SEGMENTS: ReadonlySet<string> = new Set(["", ".", ".."])

/** Шлях запиту: `/webhooks/:id/test` з `{ id: "w 1" }` → `/webhooks/w%201/test`. */
export function endpointPath(
  endpoint: Endpoint,
  params: EndpointParams = {},
): string {
  return endpoint.path.replace(PATH_PARAM, (_match, name: string) => {
    const value: EndpointParamValue | null | undefined = params[name]
    if (value === undefined || value === null)
      throw new Error(
        `endpointPath: no "${name}" for ${endpoint.method} ${endpoint.path}`,
      )
    if (typeof value === "object") return value.raw
    const segment = String(value)
    // Запит пішов би на іншу адресу: порожній сегмент дає адресу списку замість запису, а `.` і `..`
    // браузер згортає як сегменти шляху навіть закодованими.
    const isUsable =
      !UNUSABLE_SEGMENTS.has(segment) &&
      (typeof value !== "number" || Number.isFinite(value))
    if (!isUsable)
      throw new Error(
        `endpointPath: "${name}" cannot be "${segment}" for ${endpoint.method} ${endpoint.path}`,
      )
    return encodeURIComponent(segment)
  })
}

/**
 * Шаблон для маршрутизатора (MSW, сервер): параметри, відомі наперед, підставлено як є, решта лишається
 * `:назва`. `/:resource/:id/pin` з `{ resource: "invoices" }` → `/invoices/:id/pin`.
 */
export function endpointRoute(
  endpoint: Endpoint,
  fixed: Readonly<Record<string, string>> = {},
): string {
  const names = new Set(
    [...endpoint.path.matchAll(PATH_PARAM)].map((match) => match[1]),
  )
  // Помилка в назві лишила б параметр вільним, і обробник перехопив би чужі адреси.
  const unknown = Object.keys(fixed).filter((name) => !names.has(name))
  if (unknown.length)
    throw new Error(
      `endpointRoute: no "${unknown.join('", "')}" in ${endpoint.method} ${endpoint.path}`,
    )
  return endpoint.path.replace(
    PATH_PARAM,
    (match, name: string) => fixed[name] ?? match,
  )
}

/** Тіло запиту адреси: за схемою `request`, `FormData` для `form`, інакше будь-що. */
export type EndpointBody<E extends Endpoint> = E extends {
  request: z.ZodType<unknown, infer Input>
}
  ? Input
  : E extends { form: readonly string[] }
    ? FormData
    : unknown

/** Відповідь адреси: за схемою `response`, `Blob` для файла, інакше тип дає викликач. */
export type EndpointResult<E extends Endpoint> = E extends {
  response: z.ZodType<infer Output>
}
  ? Output
  : E extends { response: "file" }
    ? Blob
    : unknown

/** Назви параметрів шаблону: `/webhooks/:id/test` → `"id"`. */
type PathParamName<Path extends string> = Path extends `${string}:${infer Rest}`
  ? Rest extends `${infer Name}/${infer Tail}`
    ? Name | PathParamName<Tail>
    : Rest
  : never

/** Параметри шляху обов'язкові й названі, коли шлях запису — літерал; для запису загального типу — будь-які. */
type EndpointParamsOption<E extends Endpoint> = string extends E["path"]
  ? { params?: EndpointParams }
  : [PathParamName<E["path"]>] extends [never]
    ? { params?: undefined }
    : {
        params: Readonly<Record<PathParamName<E["path"]>, EndpointParamValue>>
      }

/** Тіло обов'язкове, коли запис має схему `request` чи частини `form`; `GET` і `DELETE` тіла не шлють. */
type EndpointBodyOption<E extends Endpoint> = E extends
  { request: z.ZodType } | { form: readonly string[] }
  ? { body: EndpointBody<E> }
  : E extends { method: "GET" | "DELETE" }
    ? { body?: undefined }
    : { body?: unknown }

export type EndpointCallOptions<E extends Endpoint> = Omit<
  RequestOptions<unknown>,
  "body" | "schema" | "responseType"
> &
  EndpointParamsOption<E> &
  EndpointBodyOption<E>

/** Третій аргумент можна пропустити, лише коли запис не вимагає ні параметрів, ні тіла. */
type EndpointCallArgs<E extends Endpoint> =
  Partial<EndpointCallOptions<E>> extends EndpointCallOptions<E>
    ? [options?: EndpointCallOptions<E>]
    : [options: EndpointCallOptions<E>]

/**
 * Запит за записом переліку методом клієнта (`client.get`, `client.post`…): шлях — із шаблону,
 * відповідь перевіряється схемою запису, файл приходить `Blob`. Пропущений параметр шляху чи тіло
 * не за схемою — помилка компіляції.
 */
export function callEndpoint<E extends Endpoint>(
  client: ApiClient,
  endpoint: E,
  ...[options]: EndpointCallArgs<E>
): Promise<EndpointResult<E>> {
  const { params, body, ...rest }: EndpointCallOptions<Endpoint> = options ?? {}
  let path: string
  try {
    path = endpointPath(endpoint, params)
  } catch (error) {
    // Відмова, а не виняток: викликач чекає проміс і ловить помилку через `.catch`.
    return Promise.reject(
      error instanceof Error ? error : new Error(String(error)),
    )
  }
  const { method, response } = endpoint
  // Клієнт шле тіло лише з `POST`, `PUT` і `PATCH`: мовчки загублене тіло гірше за відмову.
  if ((method === "GET" || method === "DELETE") && body !== undefined)
    return Promise.reject(
      new Error(`callEndpoint: ${method} ${endpoint.path} takes no body`),
    )
  const requestOptions = {
    ...rest,
    ...(typeof response === "object" ? { schema: response } : {}),
    ...(response === "file" ? { responseType: "blob" as const } : {}),
  } as RequestOptions<EndpointResult<E>>
  switch (method) {
    case "GET":
      return client.get(path, requestOptions)
    case "DELETE":
      return client.delete(path, requestOptions)
    case "POST":
      return client.post(path, body, requestOptions)
    case "PUT":
      return client.put(path, body, requestOptions)
    case "PATCH":
      return client.patch(path, body, requestOptions)
    default:
      return Promise.reject(
        new Error(
          `callEndpoint: unknown method ${String(method)} for ${endpoint.path}`,
        ),
      )
  }
}
