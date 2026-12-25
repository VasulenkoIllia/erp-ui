/**
 * Обробник MSW за записом переліку адрес (ADR-0109): метод і шлях — із запису, тож мок і клієнт не
 * розходяться в адресі.
 *
 * Тіло, яке мок прийняв (відповідь 2xx), звіряється зі схемою `request` запису в обидва боки: тіло має
 * пройти схему, а об'єктна схема має називати кожне поле верхнього рівня, яке прийшло (`z.object` зайве
 * мовчки відкидає, і довідник про таке поле не знав би). Власні перевірки мока й його коди помилок
 * лишаються як є. Розбіжність у тестах дає 500 з назвою адреси й полів, і тест, що пройшов цей шлях,
 * падає; у розробці це помилка в консолі, а відповідь мока не міняється. Перевірка йде після обробника:
 * стан мока на той час уже змінено. Тіло запису ресурсу (`"record"`, `"changes"`) схеми в переліку не має:
 * його поля дає сам ресурс (`bodyFields`), а значення перевіряє `createResourceHandlers`.
 */
import { http, type HttpHandler, type HttpResponseResolver } from "msw/http"
import { z } from "zod"

import { isDevBuild, isTestRun } from "@/registry/lib/dev-build"
import {
  endpointRoute,
  type Endpoint,
  type EndpointMethod,
} from "@/registry/lib/endpoints"
import { errorResponse } from "@/registry/lib/mock-server"

const HANDLERS = {
  GET: http.get,
  POST: http.post,
  PUT: http.put,
  PATCH: http.patch,
  DELETE: http.delete,
} as const satisfies Record<EndpointMethod, unknown>

const unchecked = new WeakSet<Response>()

/**
 * Відповідь, яку мок дав, не читаючи тіла (повтор за ключем ідемпотентності повертає перший документ):
 * тіло такого запиту зі схемою не звіряється.
 */
export function withoutBodyCheck<R extends Response>(response: R): R {
  unchecked.add(response)
  return response
}

const NOT_JSON = Symbol("not JSON")

/** Тіло запиту: `undefined`, коли його немає; текст, що не розбирається, — окрема розбіжність. */
async function sentBody(request: Request): Promise<unknown> {
  const text = await request.text()
  if (!text) return undefined
  try {
    return JSON.parse(text) as unknown
  } catch {
    return NOT_JSON
  }
}

/** Поля верхнього рівня, яких `isListed` не називає: сервер їх мовчки відкинув би. */
function unlistedFields(
  body: unknown,
  isListed: (field: string) => boolean,
): string | null {
  if (typeof body !== "object" || body === null) return null
  const unlisted = Object.keys(body).filter((field) => !isListed(field))
  return unlisted.length
    ? `accepted body fields the endpoint schema does not list (${unlisted.join(", ")})`
    : null
}

type BodyCheck = (body: unknown) => string | null

/** Тіло за схемою й без полів, яких схема не називає. */
const bySchema =
  (schema: z.ZodType): BodyCheck =>
  (body) => {
    const parsed = schema.safeParse(body)
    if (!parsed.success)
      return `accepted a body outside the endpoint schema (${parsed.error.issues
        .map((issue) => issue.path.join(".") || "body")
        .join(", ")})`
    // Відкрита схема (`looseObject`: поля розширення) і об'єднання полів не перелічують.
    if (!(schema instanceof z.ZodObject) || schema.def.catchall) return null
    return unlistedFields(body, (field) => Object.hasOwn(schema.shape, field))
  }

const checkOf = (
  { request }: Endpoint,
  bodyFields: ReadonlySet<string> | null | undefined,
): BodyCheck | null => {
  if (typeof request === "object") return bySchema(request)
  return request && bodyFields
    ? (body) => unlistedFields(body, (field) => bodyFields.has(field))
    : null
}

/** Прийняте тіло звіряється з переліком; відмови мока й адреси без схеми проходять як є. */
function withRequestCheck(
  endpoint: Endpoint,
  resolver: HttpResponseResolver,
  bodyFields: ReadonlySet<string> | null | undefined,
): HttpResponseResolver {
  const check = checkOf(endpoint, bodyFields)
  if (!check || !(isTestRun || isDevBuild)) return resolver
  return async (info) => {
    const sent = info.request.clone()
    const response = await resolver(info)
    if (!(response instanceof Response) || !response.ok) return response
    if (unchecked.has(response)) return response
    const body = await sentBody(sent)
    const mismatch =
      body === NOT_JSON ? "accepted a body that is not JSON" : check(body)
    if (!mismatch) return response
    const message = `Mock: ${endpoint.method} ${endpoint.path} ${mismatch}`
    if (isTestRun) return errorResponse(500, { code: "server", message })
    console.error(message)
    return response
  }
}

/** Перевірка до обробника адреси: відповідь-відмова чи `null` — далі вирішує обробник. */
type MockRequestGate = (
  request: Request,
  endpoint: Endpoint,
  resource: string | undefined,
) => Response | null

let requestGate: MockRequestGate | undefined

/** Правило, спільне для всіх адрес моків: куди не можна з токеном API (`lib/mock-api-token`). */
export function setMockRequestGate(gate: MockRequestGate): void {
  requestGate = gate
}

/**
 * `fixed` — параметри шляху, відомі наперед: `mockEndpoint(baseUrl, RESOURCE_ENDPOINTS.pin, resolver,
 * { resource: "invoices" })` → `PUT <baseUrl>/invoices/:id/pin`. `bodyFields` — поля, які ресурс приймає в
 * тілі запису; `null` — ресурс їх не називає, тіло не звіряється.
 */
export function mockEndpoint(
  baseUrl: string,
  endpoint: Endpoint,
  resolver: HttpResponseResolver,
  fixed?: Readonly<Record<string, string>>,
  bodyFields?: ReadonlySet<string> | null,
): HttpHandler {
  const checked = withRequestCheck(endpoint, resolver, bodyFields)
  return HANDLERS[endpoint.method](
    `${baseUrl}${endpointRoute(endpoint, fixed)}`,
    (info) =>
      requestGate?.(info.request, endpoint, fixed?.resource) ?? checked(info),
  )
}
