import { setupServer } from "msw/node"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { handlers } from "@/mocks/handlers"
import { MOCK_USERS } from "@/mocks/users"
import { API_PREFIX } from "@/registry/lib/api"
import { API_ENDPOINTS } from "@/registry/lib/api-endpoints"
import type { Endpoint, EndpointMap } from "@/registry/lib/endpoints"
import type { ModuleResource } from "@/registry/lib/module-core"
import { signInMock } from "@/registry/lib/mocks"

/**
 * Адреси моків і довідник (ADR-0126): мок не має адреси, якої довідник не знає, а адреса довідника має мок.
 * Довідник — `API_ENDPOINTS` і карти модулів (`<МОДУЛЬ>_ENDPOINTS` у `contract.ts`).
 */
const contracts = import.meta.glob<Record<string, unknown>>(
  "../../../../registry/modules/*/contract.ts",
  { eager: true },
)
const moduleMaps = Object.values(contracts).flatMap((exports) =>
  Object.entries(exports)
    .filter(([name]) => name.endsWith("_ENDPOINTS"))
    .map(([, map]) => map as EndpointMap),
)
const endpoints: Endpoint[] = [
  ...Object.values<EndpointMap>(API_ENDPOINTS),
  ...moduleMaps,
].flatMap((map) => Object.values(map))

/** Ресурси поза модулями: сторінки демо й серії нумерації, які клієнт створює й видаляє як записи. */
const DEMO_RESOURCES = [
  "documents",
  "invoices",
  "meetings",
  "numbering-series",
  "pipeline",
  "products",
]
/** Заглушки демо поза контрактом: сторінка провайдера SSO. */
const DEMO_ONLY = new Set(["POST /auth/sso/mock"])
/** Перехід браузера, а не запит: демо веде на свою сторінку провайдера, тож мока адреса не має. */
const BROWSER_ONLY = new Set(["GET /auth/sso/:provider/start"])

const resourceFiles = import.meta.glob<Record<string, unknown>>(
  "../../../../registry/modules/*/resources.ts",
  { eager: true },
)
/** Ресурси із записами: з модулів і самого демо. Лише для них діють загальні адреси `/:resource…`. */
const RESOURCES = new Set([
  ...Object.values(resourceFiles).flatMap((exports) =>
    Object.entries(exports)
      .filter(([name]) => name.endsWith("_RESOURCES"))
      .flatMap(([, list]) =>
        (list as readonly ModuleResource[]).map(({ name }) => name),
      ),
  ),
  ...DEMO_RESOURCES,
])
/** Параметри, на місці яких мок має сталу назву: дія документа, вид зображення. */
const NAMED_PARAMS = new Set([":action", ":kind"])

const segmentsOf = (path: string) => path.split("/").filter(Boolean)

/** Сегмент мока на місці сегмента довідника: `/reports` чи `/invoices/summary` загальна адреса не накриває. */
function matches(wanted: string, given: string | undefined): boolean {
  if (given === undefined) return false
  if (!wanted.startsWith(":")) return wanted === given
  if (given.startsWith(":") || NAMED_PARAMS.has(wanted)) return true
  return wanted === ":resource" && RESOURCES.has(given)
}

function covers(template: string, path: string): boolean {
  const wanted = segmentsOf(template)
  const given = segmentsOf(path)
  return (
    wanted.length === given.length &&
    wanted.every((segment, index) => matches(segment, given[index]))
  )
}

const mocks = handlers
  .map(({ info }) => info as { method?: unknown; path?: unknown })
  .map(({ method, path }) => ({
    method: String(method),
    path: String(path).replace(API_PREFIX, ""),
  }))

describe("адреси моків", () => {
  it("кожна є в довіднику", () => {
    const unknown = mocks
      .filter(
        ({ method, path }) =>
          !DEMO_ONLY.has(`${method} ${path}`) &&
          !endpoints.some(
            (endpoint) =>
              endpoint.method === method && covers(endpoint.path, path),
          ),
      )
      .map(({ method, path }) => `${method} ${path}`)
    expect(unknown).toEqual([])
  })

  it("кожна адреса довідника має мок", () => {
    const missing = endpoints
      .filter(
        (endpoint) =>
          !mocks.some(
            ({ method, path }) =>
              endpoint.method === method && covers(endpoint.path, path),
          ),
      )
      .map(({ method, path }) => `${method} ${path}`)
      .filter((address) => !BROWSER_ONLY.has(address))
    expect(missing).toEqual([])
  })
})

describe("списки ресурсів демо", () => {
  const server = setupServer(...handlers)
  beforeAll(() => {
    server.listen()
  })
  afterAll(() => {
    server.close()
  })
  const isList = (name: string) => (entry: { method: string; path: string }) =>
    entry.method === "GET" && entry.path === `/${name}`
  // Компанія, ролі й сповіщення мають свої адреси в довіднику, а фільтри людей (A2) — свої й поля розширення.
  const lists = [...RESOURCES].filter(
    (name) =>
      name !== "users" &&
      mocks.some(isList(name)) &&
      !endpoints.some(isList(name)),
  )

  it("списків не менше, ніж ресурсів модулів", () => {
    expect(lists.length).toBeGreaterThan(20)
  })

  it.each(lists)("%s: невідоме поле фільтра — 422", async (name) => {
    signInMock(MOCK_USERS[0]?.id ?? "")
    const response = await fetch(
      `${location.origin}${API_PREFIX}/${name}?conformanceUnknownField=1`,
    )
    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({
      fieldErrors: { conformanceUnknownField: "unknown_field" },
    })
  })
})
