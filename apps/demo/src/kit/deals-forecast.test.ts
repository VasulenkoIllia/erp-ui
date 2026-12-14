import { setupServer } from "msw/node"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest"

import { createApiClient, isApiError } from "@/registry/lib/api"
import { setCompanyId } from "@/registry/lib/company-scope"
import { resetScenarios } from "@/registry/lib/mock-scenarios"
import {
  createPlatformHandlers,
  signInMock,
  type MockUser,
} from "@/registry/lib/mocks"
import type { ForecastRow } from "@/registry/modules/B2-deals/contract"
import {
  forecastMonth,
  forecastPeriodOf,
  forecastPeriods,
  forecastRows,
  stageProbabilities,
  type ForecastDeal,
} from "@/registry/modules/B2-deals/forecast-rules"
import { createDealsMocks } from "@/registry/modules/B2-deals/mocks"

/**
 * Крок B2b (ADR-0117), прогноз воронки: період угоди за датою закриття від дня компанії, зважена сума — за
 * ймовірністю стадії з округленням у межах рядка; закриті угоди не лічаться. Мок `GET /deals/forecast` рахує ті самі
 * правила над угодами, які людина бачить.
 */
const TODAY = "2026-12-01"
const PROBABILITIES = stageProbabilities()

const deal = (
  status: string,
  amount: number | null,
  closeDate: string | null,
): ForecastDeal => ({ status, amount, closeDate })
const rowOf = (rows: readonly ForecastRow[], id: string) =>
  rows.find((row) => row.id === id)

describe("прогноз воронки: правила", () => {
  it("періоди — прострочені, шість місяців поспіль через новий рік, пізніше й без дати", () => {
    expect(forecastPeriods(TODAY)).toEqual([
      "overdue",
      "2026-12",
      "2027-01",
      "2027-02",
      "2027-03",
      "2027-04",
      "2027-05",
      "later",
      "none",
    ])
    expect(forecastMonth("2026-12-31", 1)).toBe("2027-01")
  })

  it("період угоди: учора — прострочена, сьогодні — поточний місяць, межа шостого місяця", () => {
    expect(forecastPeriodOf("2026-11-30", TODAY)).toBe("overdue")
    expect(forecastPeriodOf(TODAY, TODAY)).toBe("2026-12")
    expect(forecastPeriodOf("2027-05-31", TODAY)).toBe("2027-05")
    expect(forecastPeriodOf("2027-06-01", TODAY)).toBe("later")
    expect(forecastPeriodOf(null, TODAY)).toBe("none")
  })

  it("закриті угоди не лічаться, угода без суми — лише в кількості", () => {
    const rows = forecastRows(
      [
        deal("new", 1_000_00, "2026-12-10"),
        deal("proposal", null, "2026-12-20"),
        deal("won", 5_000_00, "2026-12-05"),
        deal("lost", 7_000_00, "2026-12-05"),
      ],
      { today: TODAY, probabilities: PROBABILITIES },
    )
    expect(rowOf(rows, "2026-12")).toEqual({
      id: "2026-12",
      count: 2,
      amount: 1_000_00,
      weighted: 100_00,
    })
    expect(rows.reduce((sum, row) => sum + row.count, 0)).toBe(2)
  })

  it("зважена сума округлюється в межах рядка, а не кожної угоди", () => {
    // 5 коп. × 10 % = 0,5 коп.: одна угода — 1 коп. (половиною вгору), дві в одному рядку — 1 коп., а не 2.
    const one = forecastRows([deal("new", 5, null)], {
      today: TODAY,
      probabilities: PROBABILITIES,
    })
    expect(rowOf(one, "none")?.weighted).toBe(1)
    const two = forecastRows([deal("new", 5, null), deal("new", 5, null)], {
      today: TODAY,
      probabilities: PROBABILITIES,
    })
    expect(rowOf(two, "none")?.weighted).toBe(1)
  })

  it("ймовірності проекту замінюють модульні, стадія без числа — 0", () => {
    const probabilities = stageProbabilities({ proposal: 80 })
    const rows = forecastRows(
      [
        deal("proposal", 1_000_00, "2026-11-01"),
        deal("review", 1_000_00, "2026-11-01"),
      ],
      { today: TODAY, probabilities },
    )
    expect(rowOf(rows, "overdue")).toMatchObject({
      count: 2,
      amount: 2_000_00,
      weighted: 800_00,
    })
    expect(probabilities.new).toBe(10)
  })

  it("ймовірність поза 0–100 зводиться до межі, не число — 0; назва з прототипу об'єкта — не стадія", () => {
    const probabilities = stageProbabilities({
      proposal: 150,
      negotiation: -10,
      new: Number.NaN,
    })
    expect(probabilities).toMatchObject({
      proposal: 100,
      negotiation: 0,
      new: 0,
    })
    const rows = forecastRows(
      [
        deal("proposal", 1_000_00, "2026-11-01"),
        deal("toString", 1_000_00, "2026-11-01"),
      ],
      { today: TODAY, probabilities },
    )
    expect(rowOf(rows, "overdue")).toMatchObject({
      count: 2,
      amount: 2_000_00,
      weighted: 1_000_00,
    })
  })
})

const BASE = "http://erp-deals-forecast.test/api/v1"
const COMPANY = "c1"
const PEOPLE = ["boss", "own"] as const

const person = (id: string, permissions: string[]): MockUser => ({
  id,
  name: id,
  email: `${id}@test.example`,
  password: "demo-password",
  totpCode: "111111",
  roles: [],
  permissions,
  companies: [{ id: COMPANY, name: "ТОВ «Тест»" }],
  companyId: COMPANY,
  factors: [],
})
const users = [
  person("boss", ["deals:*"]),
  person("own", ["deals:read:own"]),
  person("stranger", ["leads:read"]),
]
const mocks = createDealsMocks({
  baseUrl: BASE,
  today: TODAY,
  companyOf: () => COMPANY,
  responsibleOf: (index) => PEOPLE[index % PEOPLE.length] ?? null,
  extension: { deals: { probabilities: { proposal: 75 } } },
})
const server = setupServer(
  ...createPlatformHandlers({ users, baseUrl: BASE }),
  ...mocks.handlers,
)
const client = createApiClient({ baseUrl: BASE, getLanguage: () => "uk" })
type List<T> = { data: T[]; total: number }

const forecastOf = (query: Record<string, string> = {}) =>
  client.get<List<ForecastRow>>("/deals/forecast", {
    query: new URLSearchParams(query),
  })

describe("прогноз воронки: мок `GET /deals/forecast`", () => {
  beforeAll(() => {
    server.listen({ onUnhandledFrame: "error" })
  })
  beforeEach(() => {
    localStorage.clear()
    mocks.db.deals.reset()
    setCompanyId(COMPANY)
    signInMock("boss")
  })
  afterEach(() => {
    resetScenarios()
    server.resetHandlers()
  })
  afterAll(() => {
    server.close()
    setCompanyId(null)
  })

  it("рядки — за правилами над угодами компанії з ймовірностями розширення", async () => {
    const list = await forecastOf()
    expect(list.data).toEqual(
      forecastRows(mocks.db.deals.all(), {
        today: TODAY,
        probabilities: stageProbabilities({ proposal: 75 }),
      }),
    )
    expect(list.total).toBe(list.data.length)
  })

  it("на «Свої» — лише свої угоди, фільтр списку діє, невідоме поле — 422, без права — 403", async () => {
    signInMock("own")
    const rowsOf = (
      filter: (item: {
        responsibleId?: string | null
        status: string
      }) => boolean,
    ) =>
      forecastRows(mocks.db.deals.all().filter(filter), {
        today: TODAY,
        probabilities: stageProbabilities({ proposal: 75 }),
      })
    expect((await forecastOf()).data).toEqual(
      rowsOf((item) => item.responsibleId === "own"),
    )
    expect((await forecastOf({ status: "proposal" })).data).toEqual(
      rowsOf(
        (item) => item.responsibleId === "own" && item.status === "proposal",
      ),
    )
    const unknown = await forecastOf({ colour: "red" }).catch(
      (caught: unknown) => caught,
    )
    expect(isApiError(unknown) && unknown.status).toBe(422)
    signInMock("stranger")
    const denied = await forecastOf().catch((caught: unknown) => caught)
    expect(isApiError(denied) && denied.status).toBe(403)
  })
})
