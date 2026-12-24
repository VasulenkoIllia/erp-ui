import { setupServer } from "msw/node"
import { z } from "zod"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest"

import {
  ApiError,
  createApiClient,
  MAX_PER_PAGE,
  recordBaseSchema,
} from "@/registry/lib/api"
import {
  createDataProvider,
  GET_MANY_CHUNK_SIZE,
} from "@/registry/lib/data-provider"
import {
  FEED_MAX_PER_PAGE,
  listParamErrors,
  staleListParams,
} from "@/registry/lib/list-params"
import { withoutStaleParams, type ListState } from "@/registry/lib/list-state"
import { mockListFields } from "@/registry/lib/mock-records"
import { resetScenarios, setScenario } from "@/registry/lib/mock-scenarios"
import {
  createPlatformHandlers,
  createResourceHandlers,
  signInMock,
  type MockUser,
} from "@/registry/lib/mocks"

/** Краї параметрів списку (ADR-0111): сервер відхиляє, а не обрізає й не пропускає. */

const BASE = "http://erp.test/api/v1"
const FIELDS = new Set(["id", "name", "amount"])
const query = (text: string) => new URLSearchParams(text)

describe("listParamErrors", () => {
  it("сторінка понад межу — too_large; рівно межа проходить", () => {
    expect(
      listParamErrors(query(`perPage=${String(MAX_PER_PAGE + 1)}`), null),
    ).toEqual({ perPage: "too_large" })
    expect(
      listParamErrors(query(`perPage=${String(MAX_PER_PAGE)}`), null),
    ).toBeNull()
  })

  it.each([
    ["page=abc&perPage=1.5", { page: "invalid", perPage: "invalid" }],
    ["page=1e2", { page: "invalid" }],
    ["page=99999999999999999999", { page: "invalid" }],
    ["page=0&perPage=-1", { page: "too_small", perPage: "too_small" }],
    ["page=&perPage=", null],
    ["page=3&perPage=1", null],
  ])("номер і розмір сторінки — цілі від 1: %s", (search, expected) => {
    expect(listParamErrors(query(search), null)).toEqual(expected)
  })

  it("невідоме поле фільтра — unknown_field біля ключа, як він прийшов", () => {
    expect(
      listParamErrors(query("salary_gte=10&amount_gte=5&name=a"), FIELDS),
    ).toEqual({ salary_gte: "unknown_field" })
  })

  it("пошук і параметри списку — не помилка", () => {
    expect(
      listParamErrors(
        query("q=агро&page=2&perPage=50&sumOf=amount&sort=-name"),
        FIELDS,
      ),
    ).toBeNull()
  })

  it("ключ із суфіксом оператора читається як поле з оператором, як у фільтрі", () => {
    // Поле з назвою `valid_lt` фільтр прочитав би як `valid` з оператором: тихого порожнього списку немає.
    expect(
      listParamErrors(query("valid_lt=1"), new Set(["id", "valid_lt"])),
    ).toEqual({ valid_lt: "unknown_field" })
  })

  it("ключ `__proto__` — теж невідоме поле", () => {
    const errors = listParamErrors(query("__proto__=1"), FIELDS)
    expect(errors && Object.hasOwn(errors, "__proto__")).toBe(true)
    expect(JSON.stringify(errors)).toBe('{"__proto__":"unknown_field"}')
  })

  it("сума за невідомим полем — unknown_field біля sumOf", () => {
    expect(listParamErrors(query("sumOf=amount&sumOf=amout"), FIELDS)).toEqual({
      sumOf: "unknown_field",
    })
    // Порожнє значення розбір запиту відкидає: це не поле.
    expect(listParamErrors(query("sumOf=&sumOf=amount"), FIELDS)).toBeNull()
  })

  it("своя стеля адреси: службова стрічка відхиляє понад неї", () => {
    const over = query(`perPage=${String(FEED_MAX_PER_PAGE + 1)}`)
    expect(listParamErrors(over, null, FEED_MAX_PER_PAGE)).toEqual({
      perPage: "too_large",
    })
    expect(listParamErrors(over, null)).toBeNull()
    expect(
      listParamErrors(
        query(`perPage=${String(FEED_MAX_PER_PAGE)}`),
        null,
        FEED_MAX_PER_PAGE,
      ),
    ).toBeNull()
  })

  it("сортування за невідомим полем — unknown_field біля sort", () => {
    expect(listParamErrors(query("sort=-salary,name"), FIELDS)).toEqual({
      sort: "unknown_field",
    })
  })

  it("ресурс полів не називає — перевіряються лише номер і розмір сторінки", () => {
    expect(listParamErrors(query("salary=1&sort=salary"), null)).toBeNull()
  })
})

describe("staleListParams", () => {
  it("читає ключі фільтра й сортування з відповіді 422", () => {
    const error = new ApiError(422, {
      code: "validation",
      message: "List parameters",
      fieldErrors: {
        salary_gte: "unknown_field",
        sort: "unknown_field",
        perPage: "too_large",
      },
    })
    expect(staleListParams(error)).toEqual({
      filter: ["salary_gte"],
      sort: true,
    })
  })

  it("інша помилка — null", () => {
    expect(
      staleListParams(
        new ApiError(422, {
          code: "validation",
          message: "x",
          fieldErrors: { name: "required" },
        }),
      ),
    ).toBeNull()
    expect(
      staleListParams(new ApiError(500, { code: "server", message: "x" })),
    ).toBeNull()
    expect(staleListParams(new Error("x"))).toBeNull()
  })

  it("невідоме поле лише в сумі — прибирати зі стану списку нічого: null", () => {
    expect(
      staleListParams(
        new ApiError(422, {
          code: "validation",
          message: "List parameters",
          fieldErrors: { sumOf: "unknown_field" },
        }),
      ),
    ).toBeNull()
  })
})

describe("withoutStaleParams", () => {
  const defaults = {
    tab: "all",
    sort: { field: "name", order: "ASC" },
  } as const
  const state: ListState = {
    tab: "all",
    filter: { salary_gte: "10", name: "a" },
    sort: { field: "salary", order: "DESC" },
  }

  it("прибирає названі фільтри панелі й повертає сортування за замовчуванням", () => {
    expect(
      withoutStaleParams(state, defaults, {
        filter: ["salary_gte", "status"],
        sort: true,
      }),
    ).toEqual({
      state: { tab: "all", filter: { name: "a" }, sort: defaults.sort },
      dropped: { filter: ["salary_gte"], sort: true },
    })
  })

  it("поля вкладки чи постійного фільтра не чіпає: прибирати нічого — null", () => {
    expect(
      withoutStaleParams({ ...state, sort: defaults.sort }, defaults, {
        filter: ["status"],
        sort: true,
      }),
    ).toBeNull()
  })
})

describe("mockListFields", () => {
  it("закрита схема — її ключі; відкрита й не об'єкт — null", () => {
    expect(
      mockListFields(z.object({ id: z.string(), name: z.string() })),
    ).toEqual(new Set(["id", "name"]))
    expect(mockListFields(z.looseObject({ id: z.string() }))).toBeNull()
    expect(
      mockListFields(z.union([z.object({ a: z.string() }), z.string()])),
    ).toBeNull()
  })

  it("сувора, розширена й уточнена схема — об'єкт; довільні ключі й перетворення — null", () => {
    const base = z.object({ id: z.string() })
    expect(mockListFields(z.strictObject({ id: z.string() }))).toEqual(
      new Set(["id"]),
    )
    expect(
      mockListFields(
        base.extend({ name: z.string() }).refine((row) => row.id !== ""),
      ),
    ).toEqual(new Set(["id", "name"]))
    expect(mockListFields(base.catchall(z.string()))).toBeNull()
    // Схема-перетворення (картка з полями, які рахує сервер): полів не перелічити.
    expect(mockListFields(base.transform((row) => ({ ...row })))).toBeNull()
  })
})

const rowSchema = recordBaseSchema.extend({
  name: z.string(),
  amount: z.number().nullable(),
})
type Row = z.infer<typeof rowSchema>

const COUNT = MAX_PER_PAGE * 2 + 200
const rows = createResourceHandlers<Row>({
  baseUrl: BASE,
  resource: "rows",
  schema: rowSchema,
  searchFields: ["name"],
  data: () =>
    Array.from({ length: COUNT }, (_, index) => ({
      id: `r-${String(index + 1).padStart(4, "0")}`,
      version: 1,
      name: `Запис ${String(index + 1)}`,
      amount: index % 2 ? index : null,
    })),
})
const openRows = createResourceHandlers({
  baseUrl: BASE,
  resource: "open-rows",
  schema: z.looseObject({ id: z.string(), version: z.number() }),
  data: () => [{ id: "o-1", version: 1 }],
})

const admin: MockUser = {
  id: "admin",
  name: "admin",
  email: "admin@test.example",
  password: "demo",
  totpCode: "111111",
  roles: [],
  permissions: ["*"],
  companies: [],
  companyId: null,
  factors: [],
}

const server = setupServer(
  ...createPlatformHandlers({ baseUrl: BASE, users: [admin] }),
  ...rows.handlers,
  ...openRows.handlers,
)
const client = createApiClient({ baseUrl: BASE })
const data = createDataProvider(client)
let listRequests: URL[] = []

beforeAll(() => {
  server.listen()
  server.events.on("request:start", ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname.endsWith("/rows")) listRequests.push(url)
  })
})
beforeEach(() => {
  listRequests = []
  localStorage.clear()
  rows.db.reset()
  resetScenarios()
  signInMock("admin")
})
afterEach(() => {
  server.resetHandlers()
})
afterAll(() => {
  server.close()
})

const failure = async (promise: Promise<unknown>) => {
  const error: unknown = await promise.catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(ApiError)
  return error as ApiError
}

describe("мок списку ресурсу", () => {
  it("сторінку понад межу відхиляє, а не обрізає", async () => {
    const error = await failure(
      client.get("/rows", {
        query: query(`perPage=${String(MAX_PER_PAGE + 1)}`),
      }),
    )
    expect(error.status).toBe(422)
    expect(error.code).toBe("validation")
    expect(error.fieldErrors).toEqual({ perPage: "too_large" })
  })

  it("фільтр і сортування за невідомим полем — 422 з назвою ключа", async () => {
    const error = await failure(
      client.get("/rows", { query: query("salary_gte=10&sort=-salary") }),
    )
    expect(error.status).toBe(422)
    expect(error.fieldErrors).toEqual({
      salary_gte: "unknown_field",
      sort: "unknown_field",
    })
    expect(staleListParams(error)).toEqual({
      filter: ["salary_gte"],
      sort: true,
    })
  })

  it("поля схеми, пошук і суми проходять", async () => {
    const page = await client.get<{ total: number }>("/rows", {
      query: query("q=запис&amount_gte=1&sort=-name&sumOf=amount&perPage=10"),
    })
    expect(page.total).toBe(COUNT / 2)
  })

  it("сума за невідомим полем — 422, а не нуль", async () => {
    const error = await failure(
      client.get("/rows", { query: query("sumOf=amout") }),
    )
    expect(error.fieldErrors).toEqual({ sumOf: "unknown_field" })
  })

  it("службова стрічка зі своєю стелею відхиляє понад неї, а не обрізає", async () => {
    const error = await failure(
      client.get("/audit-events", {
        query: query(`perPage=${String(FEED_MAX_PER_PAGE + 1)}`),
      }),
    )
    expect(error.status).toBe(422)
    expect(error.fieldErrors).toEqual({ perPage: "too_large" })
    const page = await client.get<{ data: unknown[] }>("/audit-events", {
      query: query(`perPage=${String(FEED_MAX_PER_PAGE)}`),
    })
    expect(Array.isArray(page.data)).toBe(true)
  })

  it("сценарій «порожньо» завеликої сторінки не ховає", async () => {
    setScenario("empty", "audit")
    const error = await failure(
      client.get("/audit-events", {
        query: query(`perPage=${String(FEED_MAX_PER_PAGE + 1)}`),
      }),
    )
    expect(error.fieldErrors).toEqual({ perPage: "too_large" })
  })

  it("ресурс з відкритою схемою невідомого поля не відхиляє", async () => {
    const page = await client.get<{ total: number }>("/open-rows", {
      query: query("anything=1"),
    })
    expect(page.total).toBe(0)
  })
})

describe("getMany", () => {
  it("велику добірку просить частинами й віддає всі записи", async () => {
    const ids = rows.db.all().map((row) => row.id)
    const { data: found } = await data.getMany<Row>("rows", { ids })
    expect(found.map((row) => row.id).sort()).toEqual(ids)
    expect(listRequests).toHaveLength(COUNT / GET_MANY_CHUNK_SIZE)
    for (const url of listRequests) {
      expect(url.searchParams.getAll("id")).toHaveLength(GET_MANY_CHUNK_SIZE)
      expect(url.searchParams.get("perPage")).toBe(String(GET_MANY_CHUNK_SIZE))
    }
  })

  it("неповна остання частина просить рівно стільки, скільки в ній записів", async () => {
    const ids = rows.db
      .all()
      .slice(0, GET_MANY_CHUNK_SIZE + 7)
      .map((row) => row.id)
    const { data: found } = await data.getMany<Row>("rows", { ids })
    expect(found).toHaveLength(ids.length)
    expect(
      listRequests.map((url) => Number(url.searchParams.get("perPage"))),
    ).toEqual([GET_MANY_CHUNK_SIZE, 7])
  })

  it("адреса однієї частини з UUID проходить межу рядка запиту сервера (8 КБ)", () => {
    const query = new URLSearchParams(
      Array.from({ length: GET_MANY_CHUNK_SIZE }, () => [
        "id",
        crypto.randomUUID(),
      ]),
    ).toString()
    expect(query.length).toBeLessThan(8 * 1024 - 1024)
  })

  it("порожня добірка — без запиту", async () => {
    expect(await data.getMany<Row>("rows", { ids: [] })).toEqual({ data: [] })
    expect(listRequests).toHaveLength(0)
  })
})
