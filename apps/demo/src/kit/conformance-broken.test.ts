import { setupServer } from "msw/node"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { COMPANY_HEADER } from "@/registry/lib/api"
import {
  BACKGROUND_HEADER,
  SESSION_EXPIRES_HEADER,
} from "@/registry/lib/session"
import {
  RESOURCE_GROUPS,
  SERVER_GROUPS,
} from "@/registry/tools/conformance/conformance-groups"
import type {
  ConformanceDriver,
  ConformanceFetch,
} from "@/registry/tools/conformance/conformance-driver"
import {
  ConformanceFailure,
  ConformanceSkip,
} from "@/registry/tools/conformance/conformance-http"
import {
  ConformanceSession,
  type ResourceScenario,
  type Scenario,
} from "@/registry/tools/conformance/conformance-scenario"

import {
  instead,
  isList,
  isRecord,
  json,
  refusal,
  withBody,
  withCompany,
  type Breakage,
  type Flaws,
  type MockScenarioId,
  type Sent,
} from "./conformance-broken.fixtures"
import { PEOPLE_AND_ACCESS_FLAWS } from "./conformance-broken-people.fixtures"
import { TEAM_FLAWS } from "./conformance-broken-team.fixtures"
import {
  CONFORMANCE_BASE,
  conformanceHandlers,
  mockConformanceOptions,
  openMockBrowser,
  seedConformanceRoles,
} from "./conformance.fixtures"

/**
 * Перевірка самої перевірки (ADR-0126): кожен сценарій має впасти на сервері, що порушує саме його правило, і
 * назвати це правило у відмові. Тип `Record<ScenarioId, …>` не дає додати сценарій без такої вади.
 */
const withSearch =
  (change: (search: URLSearchParams) => URLSearchParams): Breakage =>
  (sent, next) =>
    isList(sent) ? next({ search: change(sent.search) }) : next()

const rowsOf = (body: Record<string, unknown>) =>
  body.data as Record<string, unknown>[]
const byCode = (left: unknown, right: unknown) =>
  String(left) < String(right) ? -1 : 1

/** Запит до одного запису йде від імені «Північ», хто б не питав: членства й компанії не перевірено. */
const recordsOfNorth =
  (matches: (sent: Sent) => boolean): Breakage =>
  (sent, next) =>
    matches(sent) && sent.headers.get(COMPANY_HEADER) === "south"
      ? withCompany("south", "north")(sent, next)
      : next()

/** `companyId` у тілі зміни переносить запис: далі його видно в «Південь». */
function movedByPatch(): Breakage {
  let isMoved = false
  return (sent, next) => {
    if (sent.method === "PATCH" && "companyId" in sent.body) isMoved = true
    return isMoved && isList(sent)
      ? withCompany("south", "north")(sent, next)
      : next()
  }
}

const FLAWS: Record<MockScenarioId, Flaws> = {
  ...TEAM_FLAWS,
  ...PEOPLE_AND_ACCESS_FLAWS,
  "session.login": [
    [
      withBody(
        ({ path }) => path === "/me",
        (me) => ({ ...me, companyId: "south" }),
      ),
      "типова компанія",
    ],
  ],
  "session.wrong-password": [
    [
      withBody(
        ({ body }, { status }) =>
          status === 401 && String(body.email).startsWith("unknown-"),
        (error) => ({ ...error, message: "No such account" }),
      ),
      "той самий текст",
    ],
  ],
  "session.guest": [
    [
      instead(
        ({ method, path }, { status }) =>
          method === "GET" && path === "/roles" && status === 401,
        () => json([]),
      ),
      "GET /roles → 200",
    ],
    // Запис шукають раніше, ніж перевіряють сесію.
    [
      instead(
        ({ method, path }, { status }) =>
          method === "DELETE" && path.startsWith("/roles/") && status === 401,
        () => refusal(404, "not_found"),
      ),
      '"DELETE /roles/:id" у `without`',
    ],
    // Без захисту лише другий ресурс.
    [
      instead(
        ({ method, path }, { status }) =>
          method === "GET" && path === "/contacts" && status === 401,
        () => json({ data: [], total: 0 }),
      ),
      "GET /contacts → 200",
    ],
  ],
  "session.expiry": [
    [
      async ({ headers }, next) => {
        const response = await next()
        if (headers.get(BACKGROUND_HEADER) !== "1") return response
        const changed = new Headers(response.headers)
        changed.set(
          SESSION_EXPIRES_HEADER,
          new Date(Date.now() + 3_600_000_000).toISOString(),
        )
        return new Response(response.body, { headers: changed })
      },
      "той самий кінець сесії",
    ],
    // Список продовжує сесію, `/me` — ні.
    [
      (sent, next) => {
        const changed = new Headers(sent.headers)
        if (isList(sent)) changed.delete(BACKGROUND_HEADER)
        return next({ headers: changed })
      },
      "той самий кінець сесії",
    ],
    [
      async (sent, next) => {
        const response = await next()
        if (!isList(sent)) return response
        const changed = new Headers(response.headers)
        changed.delete(SESSION_EXPIRES_HEADER)
        return new Response(response.body, { headers: changed })
      },
      "GET /notes: очікували заголовок",
    ],
    [
      ({ path }, next) =>
        path === "/auth/session/extend"
          ? Promise.resolve(json({ expiresAt: "2026-12-24T10:00:00.000Z" }))
          : next(),
      "після «Продовжити роботу»",
    ],
  ],
  "session.logout": [
    [
      ({ path }, next) =>
        path === "/auth/logout"
          ? Promise.resolve(new Response(null, { status: 204 }))
          : next(),
      "очікували 401 unauthenticated",
    ],
  ],
  "platform.shapes": [
    [
      instead(
        ({ method, path }, { ok }) =>
          method === "GET" && path === "/roles" && ok,
        () => json({ roles: [] }),
      ),
      "GET /roles: відповідь 200 не за схемою",
    ],
  ],
  "company.permissions": [
    [
      withBody(
        ({ path }) => path === "/me",
        (me) => ({ ...me, permissions: ["*"] }),
      ),
      "лише права перегляду",
    ],
    [
      withBody(
        ({ path, headers }) =>
          path === "/me" && headers.get(COMPANY_HEADER) === "north",
        (me) => ({ ...me, permissions: ["notes:read", "notes:delete"] }),
      ),
      "лише права перегляду",
    ],
  ],
  "company.isolation": [
    [withCompany("south", "north"), "порожній список"],
    [
      recordsOfNorth((sent) => isList(sent) && sent.search.has("id")),
      "порожню добірку за `id`",
    ],
    [recordsOfNorth(isRecord), "очікували 404 not_found"],
  ],
  "company.membership": [
    [withCompany("north", "south"), "очікували 403 forbidden"],
    // Членство перевірено на списку й створенні, а на самому записі — ні.
    [
      instead(
        (sent, { status }) =>
          sent.method === "GET" && isRecord(sent) && status === 403,
        () =>
          json({
            id: "n1",
            version: 1,
            title: "чуже",
            amount: 0,
            comment: null,
          }),
      ),
      "очікували 403 forbidden",
    ],
  ],
  "company.default": [
    [withCompany(null, "south"), "типової компанії"],
    [
      withBody(
        (sent) => isList(sent) && !sent.headers.has(COMPANY_HEADER),
        (list) => ({
          ...list,
          data: [...rowsOf(list), ...rowsOf(list)],
          total: 2,
        }),
      ),
      "типової компанії",
    ],
  ],
  "company.server-fields": [
    [
      withBody(
        ({ method }, { status }) => method === "POST" && status === 201,
        (record) => ({ ...record, version: 99 }),
      ),
      "`version: 1`",
    ],
    [
      withBody(
        ({ method }, { status }) => method === "POST" && status === 201,
        (record) => ({ ...record, id: "chosen-by-client" }),
      ),
      "`id` від сервера",
    ],
    [
      // Поле компанії з тіла: запис опиняється там, де назвав клієнт.
      ({ method, body, headers }, next) => {
        const changed = new Headers(headers)
        if (method === "POST" && typeof body.companyId === "string")
          changed.set(COMPANY_HEADER, body.companyId)
        return next({ headers: changed })
      },
      "запису в іншій компанії немає",
    ],
    // Те саме в зміні: запис переїхав до другої компанії.
    [movedByPatch(), "запису в іншій компанії немає"],
    // Відхиляє кожну зміну, а не лише службові поля.
    [
      instead(
        (sent, { ok }) => sent.method === "PATCH" && isRecord(sent) && ok,
        () => refusal(422, "validation"),
      ),
      "очікували 200",
    ],
  ],
  "lists.page-default": [
    [withBody(isList, (list) => ({ ...list, data: [] })), "25 рядків"],
    [
      withSearch((search) => {
        const changed = new URLSearchParams(search)
        changed.set("perPage", "500")
        return changed
      }),
      "25 рядків",
    ],
  ],
  "lists.search": [
    [
      withSearch((search) => {
        const q = search.get("q") ?? ""
        return q === q.toUpperCase() ? new URLSearchParams({ q: "ні" }) : search
      }),
      "очікували рядки",
    ],
    // Регістр зведено лише в запиті: «іван» не знаходить «Іван».
    [
      withSearch((search) =>
        search.get("q")?.endsWith(" один")
          ? new URLSearchParams({ q: "ні" })
          : search,
      ),
      "Один",
    ],
  ],
  "lists.filter": [
    [
      withSearch(
        (search) =>
          new URLSearchParams(
            [...new Set(search.keys())].map((key) => [
              key,
              search.get(key) ?? "",
            ]),
          ),
      ),
      "очікували рядки",
    ],
    // Рівність як пошук підрядка.
    [
      withSearch((search) => {
        const [title, ...rest] = search.getAll("title")
        return title && !rest.length
          ? new URLSearchParams({ q: title })
          : search
      }),
      "очікували рядки",
    ],
  ],
  "lists.range": [
    [
      withSearch(
        (search) =>
          new URLSearchParams(search.toString().replace("_gt=", "_gte=")),
      ),
      "очікували рядки",
    ],
  ],
  "lists.sums": [
    [
      withBody(
        ({ search }) => search.has("sumOf"),
        (list) => ({ ...list, sums: { amount: 9 } }),
      ),
      "sums.amount = 129",
    ],
  ],
  "lists.sort": [
    [
      withBody(
        ({ search }) => search.get("sort") === "title",
        (list) => ({
          ...list,
          data: rowsOf(list).sort((a, b) => byCode(a.title, b.title)),
        }),
      ),
      "очікували рядки",
    ],
  ],
  "lists.sort-empty": [
    [
      withBody(
        ({ search }) => search.get("sort") === "comment",
        (list) => ({ ...list, data: rowsOf(list).reverse() }),
      ),
      "очікували рядки",
    ],
  ],
  "lists.pages": [
    [
      withBody(isList, (list) => ({ ...list, total: rowsOf(list).length })),
      "total 3",
    ],
  ],
  "lists.page-limits": [
    [
      withSearch((search) => {
        const changed = new URLSearchParams(search)
        if (changed.get("page") === "abc") changed.delete("page")
        return changed
      }),
      "очікували 422 validation",
    ],
  ],
  "lists.unknown-field": [
    [
      withSearch((search) => {
        const changed = new URLSearchParams(search)
        changed.delete("sort")
        return changed
      }),
      "очікували 422 validation",
    ],
    [
      async (sent, next) => {
        if (!sent.search.has("sumOf")) return next()
        const response = await next({ search: new URLSearchParams() })
        const list = (await response.json()) as Record<string, unknown>
        return json({ ...list, sums: {} })
      },
      "очікували 422 validation",
    ],
    // Суми рахує, а невідоме поле мовчки відкидає.
    [
      withSearch((search) =>
        search.get("sumOf") === "conformanceUnknownField"
          ? new URLSearchParams()
          : search,
      ),
      "очікували 422 validation",
    ],
  ],
  "records.create": [
    [
      withBody(
        (sent, { ok }) => sent.method === "GET" && isRecord(sent) && ok,
        (record) => ({ ...record, title: "інший" }),
      ),
      "поле title із тіла запиту",
    ],
    // Поле сервер прийняв, але не зберіг.
    [
      withBody(
        ({ method }, { status }) => method === "POST" && status === 201,
        (record) => ({ ...record, amount: 1 }),
      ),
      "поле amount із тіла запиту",
    ],
  ],
  "records.required": [
    [
      withBody(
        (_sent, { status }) => status === 422,
        (error) => ({ ...error, fieldErrors: { title: "Заповніть поле" } }),
      ),
      'fieldErrors: { "title": "required" }',
    ],
  ],
  "records.update": [
    [
      withBody(
        ({ method }, { ok }) => method === "PATCH" && ok,
        (record) => ({ ...record, amount: 7 }),
      ),
      "поле amount без змін",
    ],
    // У відповіді все гаразд, а збережено інше.
    [
      withBody(
        (sent, { ok }) => sent.method === "GET" && isRecord(sent) && ok,
        (record) => ({ ...record, comment: null }),
      ),
      "поле comment без змін",
    ],
  ],
  "records.conflict": [
    [
      withBody(
        (_sent, { status }) => status === 409,
        ({ code, message }) => ({ code, message }),
      ),
      "`current` — запис за схемою",
    ],
    [
      withBody(
        (_sent, { status }) => status === 409,
        (error) => ({
          ...error,
          current: { ...(error.current as object), id: "інший" },
        }),
      ),
      "із його `id` та версією",
    ],
  ],
  "records.concurrent": [
    [
      async ({ method }, next) => {
        const response = await next()
        if (method !== "PATCH" || response.status !== 409) return response
        const { current } = (await response.json()) as { current: unknown }
        return json(current)
      },
      "очікували 409 conflict",
    ],
  ],
  "records.delete": [
    [
      ({ method }, next) =>
        method === "DELETE"
          ? Promise.resolve(new Response(null, { status: 204 }))
          : next(),
      "очікували 404 not_found",
    ],
    // Позначка видалення, про яку список не знає.
    [withBody(isList, (list) => ({ ...list, total: 1 })), "порожній список"],
  ],
  "records.permissions": [
    [
      instead(
        ({ method }, { status }) => method === "PATCH" && status === 403,
        () => refusal(404, "not_found"),
      ),
      "очікували 403 forbidden",
    ],
    // Роль — типової компанії людини, хоч запит у «Північ».
    [
      (sent, next) =>
        sent.method === "POST" && !Object.keys(sent.body).length
          ? withCompany("north", "south")(sent, next)
          : next(),
      "POST /notes: очікували 403 forbidden",
    ],
    // Видалення шукає запис раніше, ніж перевіряє право.
    [
      instead(
        ({ method }, { status }) => method === "DELETE" && status === 403,
        () => refusal(404, "not_found"),
      ),
      "очікували 403 forbidden",
    ],
  ],
}

/** «Браузер», між яким і моками стоїть вада. */
function openBroken(breakage: Breakage): ConformanceFetch {
  const browser = openMockBrowser()
  return (url, init = {}) => {
    const { pathname, searchParams } = new URL(url)
    const headers = new Headers(init.headers)
    return breakage(
      {
        method: init.method ?? "GET",
        path: pathname.slice(new URL(CONFORMANCE_BASE).pathname.length),
        search: searchParams,
        headers,
        body:
          typeof init.body === "string"
            ? (JSON.parse(init.body) as Record<string, unknown>)
            : {},
      },
      ({ search = searchParams, headers: changed = headers } = {}) => {
        const target = new URL(url)
        target.search = search.toString()
        return browser(target.href, { ...init, headers: changed })
      },
    )
  }
}

/** `session.expiry` чекає кілька секунд: зсув кінця сесії менший за його округлення. */
const SCENARIO_TIMEOUT_MS = 20_000

const BLOCKED_PROFILE = {
  id: "colleague",
  name: "Перевірка Колега",
  email: "conformance-colleague@erp-ui.example",
  roles: [],
  permissions: [],
  companies: [],
  companyId: null,
  factors: [],
}

const [notes] = mockConformanceOptions.resources
if (!notes) throw new Error("conformance.fixtures: no resources")

const scenarios = [
  ...Object.values(SERVER_GROUPS)
    .flat<readonly (readonly Scenario[])[]>()
    .map(({ id, run }: Scenario) => ({ id, run })),
  ...Object.values(RESOURCE_GROUPS)
    .flat<readonly (readonly ResourceScenario[])[]>()
    .map(({ id, run }: ResourceScenario) => ({
      id,
      run: (session: ConformanceSession) => run(session.resource(notes)),
    })),
]

const server = setupServer(...conformanceHandlers())
beforeAll(() => {
  server.listen()
})
beforeEach(seedConformanceRoles)
afterAll(() => {
  server.close()
})

/** Чим упав сценарій на сервері з цією вадою; `undefined` — не впав. */
async function failureOf(
  id: string,
  breakage: Breakage,
  driver?: Partial<ConformanceDriver>,
): Promise<unknown> {
  const scenario = scenarios.find((item) => item.id === id)
  if (!scenario) throw new Error(`No scenario ${id}`)
  const session = new ConformanceSession({
    ...mockConformanceOptions,
    open: () => openBroken(breakage),
    ...driver,
  })
  try {
    await scenario.run(session)
    return undefined
  } catch (error) {
    return error
  }
}

describe("сценарій падає на сервері, що порушує його правило", () => {
  it("назви сценаріїв не повторюються", () => {
    const ids = scenarios.map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  // Контроль: без вади той самий шлях зелений, тож падіння нижче — від вади, а не від чогось спільного.
  it.each(
    scenarios.filter(
      ({ id }) => Object.hasOwn(FLAWS, id) && id !== "records.permanent",
    ),
  )(
    "$id: без вади не падає",
    { timeout: SCENARIO_TIMEOUT_MS },
    async ({ id }) => {
      expect(await failureOf(id, (_sent, next) => next())).toBeUndefined()
    },
  )

  it("свій вхід, що впускає заблоковану людину, — вада", async () => {
    let isIn = false
    const letsIn: Breakage = async ({ path }, next) => {
      const response = await next()
      if (path === "/auth/login" && response.status === 403) {
        isIn = true
        return json({ status: "authenticated" })
      }
      return isIn && path === "/me" && response.status === 401
        ? json(BLOCKED_PROFILE)
        : response
    }
    const failure = await failureOf("access.block", letsIn, {
      signIn: async (browser, { email, password }) => {
        const response = await browser(`${CONFORMANCE_BASE}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        })
        if (!response.ok) throw new Error("Sign-in refused")
      },
    })
    expect(String(failure)).toContain("а вона ввійшла")
  })

  it.each(
    Object.entries(FLAWS).flatMap(([id, flaws]) =>
      flaws.map(([breakage, says]) => ({ id, says, breakage })),
    ),
  )(
    "$id: $says",
    { timeout: SCENARIO_TIMEOUT_MS },
    async ({ id, says, breakage }) => {
      const failure = await failureOf(id, breakage)
      expect(failure).toBeInstanceOf(ConformanceFailure)
      expect(String(failure)).toContain(says)
    },
  )

  it("сервер без сум: сценарій пропущено з причиною, а не зелений", async () => {
    const failure = await failureOf(
      "lists.sums",
      withBody(isList, ({ data, total }) => ({ data, total })),
    )
    expect(failure).toBeInstanceOf(ConformanceSkip)
  })

  it("адреса й група з `without` не перевіряються, решта — так", async () => {
    const withoutRoute: Breakage = instead(
      ({ path }, { status }) =>
        (path.startsWith("/roles/") || path.startsWith("/webhooks")) &&
        status === 401,
      () => refusal(404, "not_found"),
    )
    const failure = await failureOf("session.guest", withoutRoute, {
      without: ["webhooks", "DELETE /roles/:id"],
    })
    expect(String(failure)).toContain('"PATCH /roles/:id" у `without`')
    expect(String(failure)).not.toMatch(/webhooks|DELETE/)
  })

  it("текст замість JSON — вада, а не адреса, якої немає", async () => {
    const failure = await failureOf(
      "records.create",
      instead(
        ({ method }) => method === "POST",
        () => new Response("<h1>Cannot POST</h1>", { status: 404 }),
      ),
    )
    expect(String(failure)).toContain("очікували JSON")
  })
})
