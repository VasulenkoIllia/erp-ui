/**
 * Запити перевірки (ADR-0126). Кожна відповідь звіряється сама: успішна — зі схемою адреси, відмова —
 * з форматом помилки й статусом її коду (ADR-0111), 5xx — завжди вада. Сценарій додає лише своє правило.
 *
 * Свій клієнт, а не `createApiClient`: той один на застосунок (компанія й термін сесії — спільні), а тут
 * одночасно працюють кілька людей у двох компаніях.
 */
import { z } from "zod"

import {
  apiErrorSchema,
  COMPANY_HEADER,
  listResultSchema,
  type ApiErrorBody,
} from "@/lib/api"
import { API_ERROR_STATUS, type ServerApiErrorCode } from "@/lib/api-errors"
import {
  endpointPath,
  type Endpoint,
  type EndpointParams,
} from "@/lib/endpoints"

import type { ConformanceFetch } from "./conformance-driver"

/** Бекенд не за контрактом: текст каже адресу, що чекали й що прийшло. */
export class ConformanceFailure extends Error {
  override name = "ConformanceFailure"
}

/** Правило до цього бекенду не застосовується (сервер без сум): сценарій пропущено, причина — у звіті. */
export class ConformanceSkip extends Error {
  override name = "ConformanceSkip"
}

export const REQUEST_TIMEOUT_MS = 10_000
const SHOWN_BODY_LENGTH = 300

export interface Reply {
  /** `PATCH /contacts/17?…` — для тексту відмови. */
  readonly address: string
  readonly status: number
  readonly headers: Headers
  /** JSON відповіді, як він прийшов; без тіла — `null`; не JSON — текст. */
  readonly body: unknown
  readonly isJson: boolean
}

export interface SendOptions {
  readonly params?: EndpointParams
  readonly query?: string
  readonly body?: unknown
  /** `X-Company-Id`; без нього — типова компанія людини. */
  readonly companyId?: string
  readonly headers?: Readonly<Record<string, string>>
  /** Схема запису для адрес ресурсу (`"record"`, `"list"`): її дає контракт модуля. */
  readonly record?: z.ZodType
}

/** Одна адреса у звіті: які статуси й коди помилок сервер дав. */
export interface EndpointCalls {
  readonly endpoint: Endpoint
  readonly statuses: Set<number>
  readonly errorCodes: Set<string>
}

export type CallLog = Map<Endpoint, EndpointCalls>

/** Адреси, що дали успішну відповідь (і схему, коли вона є): на решті перевірка бачила лише відмови. */
export const checkedEndpoints = (calls: CallLog): Endpoint[] =>
  [...calls.values()]
    .filter(({ statuses }) => [...statuses].some((status) => status < 400))
    .map(({ endpoint }) => endpoint)

const SECRET_FIELD = /password|token|secret|authorization|cookie/i
const HIDDEN = "•••"

/** Звіт лишається в журналі CI: пароль чи токен, який сервер віддав, туди не потрапляє. */
function withoutSecrets(value: unknown): unknown {
  if (typeof value === "string")
    return value.replace(/([?&]token=)[^&#\s"]+/g, `$1${HIDDEN}`)
  if (Array.isArray(value)) return value.map(withoutSecrets)
  if (typeof value !== "object" || value === null) return value
  return Object.fromEntries(
    Object.entries(value).map(([field, item]: [string, unknown]) => {
      // `fieldErrors: { password: "invalid" }` — код помилки, а не пароль.
      if (field === "fieldErrors") return [field, item]
      const isSecret = typeof item === "string" && SECRET_FIELD.test(field)
      return [field, isSecret ? HIDDEN : withoutSecrets(item)]
    }),
  )
}

function shown(body: unknown): string {
  const text = JSON.stringify(withoutSecrets(body)) ?? ""
  return text.length > SHOWN_BODY_LENGTH
    ? `${text.slice(0, SHOWN_BODY_LENGTH)}…`
    : text
}

export const replyText = ({ status, body }: Reply): string =>
  `${String(status)} ${shown(body)}`

export function fail(reply: Reply, expected: string): never {
  throw new ConformanceFailure(
    `${reply.address}: очікували ${expected}, сервер відповів ${replyText(reply)}`,
  )
}

const issuesText = (error: z.ZodError) =>
  error.issues
    .map((issue) => `${issue.path.join(".") || "тіло"}: ${issue.message}`)
    .join("; ")

const isKnownCode = (code: string): code is ServerApiErrorCode =>
  Object.hasOwn(API_ERROR_STATUS, code)

/** Схема успішної відповіді: своя в адреси, для адрес ресурсу — зі схеми запису. */
function responseSchema(
  { response }: Endpoint,
  record: z.ZodType | undefined,
): z.ZodType | undefined {
  if (typeof response === "object") return response
  if (!record) return undefined
  if (response === "list") return listResultSchema(record)
  return response === "record" ? record : undefined
}

function checkFormat(
  reply: Reply,
  endpoint: Endpoint,
  record: z.ZodType | undefined,
): void {
  if (reply.status >= 500) fail(reply, "відповідь без збою сервера")
  if (!reply.isJson) fail(reply, "JSON")
  if (reply.status < 400) {
    const parsed = responseSchema(endpoint, record)?.safeParse(reply.body)
    if (parsed?.error)
      throw new ConformanceFailure(
        `${reply.address}: відповідь ${String(reply.status)} не за схемою (${issuesText(parsed.error)}): ${shown(reply.body)}`,
      )
    return
  }
  const parsed = apiErrorSchema.safeParse(reply.body)
  if (!parsed.success)
    fail(reply, `помилку { code, message } (${issuesText(parsed.error)})`)
  const { code } = parsed.data
  if (isKnownCode(code) && API_ERROR_STATUS[code] !== reply.status)
    fail(reply, `код ${code} зі статусом ${String(API_ERROR_STATUS[code])}`)
}

/** Тіло як JSON; HTML сторінки помилки чи текст маршрутизатора — рядком: сценарій покаже його у відмові. */
function parseBody(text: string): Pick<Reply, "body" | "isJson"> {
  if (!text) return { body: null, isJson: true }
  try {
    return { body: JSON.parse(text) as unknown, isJson: true }
  } catch {
    return { body: text, isJson: false }
  }
}

/** Мережева помилка чи тайм-аут — з адресою, на якій вони сталися. */
export async function reached<T>(
  address: string,
  request: () => Promise<T>,
): Promise<T> {
  try {
    return await request()
  } catch (error) {
    throw new ConformanceFailure(
      `${address}: сервер не відповів (${error instanceof Error ? error.message : String(error)})`,
      { cause: error },
    )
  }
}

/** Запити однієї людини до одного бекенду. */
export class ConformanceClient {
  private readonly baseUrl: string
  private readonly browser: ConformanceFetch
  private readonly calls: CallLog

  constructor(baseUrl: string, browser: ConformanceFetch, calls: CallLog) {
    this.baseUrl = baseUrl
    this.browser = browser
    this.calls = calls
  }

  /** Запит без перевірки формату: для сценаріїв, де маршруту може не бути. */
  async raw(endpoint: Endpoint, options: SendOptions = {}): Promise<Reply> {
    const { params, query, body, companyId, headers: extra } = options
    const path = `${endpointPath(endpoint, params)}${query ? `?${query}` : ""}`
    const address = `${endpoint.method} ${path}`
    const headers = new Headers({ Accept: "application/json", ...extra })
    if (body !== undefined) headers.set("Content-Type", "application/json")
    if (companyId) headers.set(COMPANY_HEADER, companyId)
    return reached(address, async () => {
      const response = await this.browser(`${this.baseUrl}${path}`, {
        method: endpoint.method,
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      return {
        address,
        status: response.status,
        headers: response.headers,
        ...parseBody(await response.text()),
      }
    })
  }

  async send(endpoint: Endpoint, options: SendOptions = {}): Promise<Reply> {
    const reply = await this.raw(endpoint, options)
    this.record(endpoint, reply)
    checkFormat(reply, endpoint, options.record)
    return reply
  }

  private record(endpoint: Endpoint, { status, body }: Reply): void {
    const calls = this.calls.get(endpoint) ?? {
      endpoint,
      statuses: new Set<number>(),
      errorCodes: new Set<string>(),
    }
    calls.statuses.add(status)
    const error = status >= 400 ? apiErrorSchema.safeParse(body) : null
    if (error?.success) calls.errorCodes.add(error.data.code)
    this.calls.set(endpoint, calls)
  }
}

const BATCH_SIZE = 5

/** Багато однакових запитів — пачками: швидше, ніж по одному, і без навали на сервер. */
export async function inBatches<Item, Result>(
  items: readonly Item[],
  request: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results: Result[] = []
  for (let start = 0; start < items.length; start += BATCH_SIZE)
    results.push(
      ...(await Promise.all(
        items.slice(start, start + BATCH_SIZE).map(request),
      )),
    )
  return results
}

/* --------------------------------- Перевірки --------------------------------- */

export function expectStatus(reply: Reply, status: number): void {
  if (reply.status !== status) fail(reply, String(status))
}

/** Успіх дії з тілом: 200 чи 201 — клієнт кіта читає їх однаково. Схему відповіді вже звірено. */
export function expectSaved(reply: Reply): void {
  expectRule(reply, reply.status === 200 || reply.status === 201, "200 чи 201")
}

/** Відмова з цим кодом і його статусом; повертає тіло помилки. */
export function expectError(
  reply: Reply,
  code: ServerApiErrorCode,
): ApiErrorBody {
  const status = API_ERROR_STATUS[code]
  const parsed = apiErrorSchema.safeParse(reply.body)
  if (reply.status !== status || !parsed.success || parsed.data.code !== code)
    fail(reply, `${String(status)} ${code}`)
  return parsed.data
}

/** 422 `validation` з кодом біля поля чи параметра. */
export function expectFieldError(
  reply: Reply,
  field: string,
  code: string,
): void {
  const parsed = apiErrorSchema.safeParse(reply.body)
  const isExpected =
    reply.status === API_ERROR_STATUS.validation &&
    parsed.data?.code === "validation" &&
    parsed.data.fieldErrors?.[field] === code
  // Поле — у тексті завжди: сервер, що прийняв хибне значення, відповідає 200, і саме по собі це не каже, на чому.
  if (!isExpected)
    fail(reply, `422 validation, fieldErrors: { "${field}": "${code}" }`)
}

/** Правило, яке не зводиться до статусу: `holds` — чи виконано. */
export function expectRule(
  reply: Reply,
  holds: boolean,
  expected: string,
): void {
  if (!holds) fail(reply, expected)
}

/**
 * `id` нового рядка колекції тимчасовий: свій дає сервер (ADR-0028, ADR-0056). Елемент із самого `id` — не
 * рядок, а посилання на інший запис, і воно мусить зберегтись.
 */
function withoutLineId(item: unknown): unknown {
  if (typeof item !== "object" || item === null || !("id" in item)) return item
  const { id, ...rest } = item
  void id
  return Object.keys(rest).length ? rest : item
}

/**
 * Чи збереглося передане: порядок ключів не важить (база може віддати інший), а зайве поле — не розбіжність
 * (рядкам колекції сервер дає `id`).
 */
export function isKept(sent: unknown, saved: unknown): boolean {
  if (Array.isArray(sent))
    return (
      Array.isArray(saved) &&
      saved.length === sent.length &&
      sent.every((item, index) => isKept(withoutLineId(item), saved[index]))
    )
  if (typeof sent !== "object" || sent === null) return Object.is(sent, saved)
  return (
    typeof saved === "object" &&
    saved !== null &&
    Object.entries(sent).every(([field, item]) =>
      isKept(item, (saved as Record<string, unknown>)[field]),
    )
  )
}

const recordSchema = z.looseObject({
  id: z.string().min(1),
  version: z.number(),
})
export type AnyRecord = z.infer<typeof recordSchema>

export function recordOf(reply: Reply): AnyRecord {
  const parsed = recordSchema.safeParse(reply.body)
  if (!parsed.success) fail(reply, "запис із `id` рядком і `version` числом")
  return parsed.data
}

const listSchema = z.looseObject({
  data: z.array(recordSchema),
  total: z.number(),
  // Не просили — немає або `null`: клієнт кіта читає обидва однаково.
  sums: z.record(z.string(), z.number()).nullish(),
})

export function listOf(reply: Reply): z.infer<typeof listSchema> {
  const parsed = listSchema.safeParse(reply.body)
  if (!parsed.success) fail(reply, "список `{ data, total }`")
  return parsed.data
}
