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
import { createTrashMocks } from "@/registry/lib/mock-trash"
import {
  createPlatformHandlers,
  signInMock,
  type MockUser,
} from "@/registry/lib/mocks"
import {
  dealSchemaFor,
  leadSchemaFor,
  type Deal,
  type Lead,
} from "@/registry/modules/B2-deals/contract"
import { createDealsFixtures } from "@/registry/modules/B2-deals/fixtures"
import { createDealsMocks } from "@/registry/modules/B2-deals/mocks"

/**
 * Крок B2a (ADR-0116), моки модуля B2: стадія угоди змінюється з версією будь-куди, 409 віддає `current`; сума
 * колонки дошки — `sumOf=amount` без угод без суми; «свої» угоди й ліди на `read:own`; схема відхиляє суму з
 * копійками дробом і невідоме джерело ліда.
 */
const BASE = "http://erp-deals.test/api/v1"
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
  person("boss", ["deals:*", "leads:*"]),
  person("own", [
    "deals:read:own",
    "deals:create",
    "deals:update:own",
    "leads:read:own",
    "leads:create",
    "leads:update:own",
  ]),
]

const trash = createTrashMocks({ baseUrl: BASE })
const mocks = createDealsMocks({
  baseUrl: BASE,
  today: "2026-12-01",
  companyOf: () => COMPANY,
  responsibleOf: (index) => PEOPLE[index % PEOPLE.length] ?? null,
  clientOf: (index) => `org-${String(index + 1)}`,
  trash: { bin: trash.bin },
})
const server = setupServer(
  ...createPlatformHandlers({ users, baseUrl: BASE }),
  ...trash.handlers,
  ...mocks.handlers,
)
const client = createApiClient({ baseUrl: BASE, getLanguage: () => "uk" })

type List<T> = { data: T[]; total: number; sums?: Record<string, number> }

const failureOf = async (promise: Promise<unknown>) => {
  const error: unknown = await promise.catch((caught: unknown) => caught)
  if (!isApiError(error)) throw new Error("expected ApiError")
  return error
}
const firstDeal = (filter: (deal: Deal) => boolean) => {
  const deal = mocks.db.deals.all().find(filter)
  if (!deal) throw new Error("no deal in the seed")
  return deal
}

describe("модуль B2: угоди й ліди в моках", () => {
  beforeAll(() => {
    server.listen({ onUnhandledFrame: "error" })
  })
  beforeEach(() => {
    localStorage.clear()
    trash.reset()
    mocks.db.deals.reset()
    mocks.db.leads.reset()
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

  it("засів проходить схеми контракту й має всі стадії та угоду без суми", () => {
    const { deals, leads } = createDealsFixtures({ locale: "en" })
    const dealSchema = dealSchemaFor()
    const leadSchema = leadSchemaFor()
    for (const deal of deals)
      expect(dealSchema.safeParse(deal).success).toBe(true)
    for (const lead of leads)
      expect(leadSchema.safeParse(lead).success).toBe(true)
    expect(new Set(deals.map((deal) => deal.status))).toEqual(
      new Set(["new", "negotiation", "proposal", "won", "lost"]),
    )
    expect(deals.some((deal) => deal.amount === null)).toBe(true)
  })

  it("сума колонки — лише угоди стадії з сумою, у мінорних одиницях", async () => {
    const list = await client.get<List<Deal>>("/deals", {
      query: new URLSearchParams({ status: "new", sumOf: "amount" }),
    })
    const expected = mocks.db.deals
      .all()
      .filter((deal) => deal.status === "new")
      .reduce((sum, deal) => sum + (deal.amount ?? 0), 0)
    expect(list.sums?.amount).toBe(expected)
    expect(list.total).toBe(
      mocks.db.deals.all().filter((deal) => deal.status === "new").length,
    )
  })

  it("стадія змінюється з версією будь-куди, і назад теж", async () => {
    const deal = firstDeal((item) => item.status === "proposal")
    const won = await client.patch<Deal>(`/deals/${deal.id}`, {
      status: "won",
      version: deal.version,
    })
    expect(won).toMatchObject({ status: "won", version: deal.version + 1 })
    const back = await client.patch<Deal>(`/deals/${deal.id}`, {
      status: "new",
      version: won.version,
    })
    expect(back.status).toBe("new")
  })

  it("стара версія — 409 з `current`: дошка показує, що збережено зараз", async () => {
    const deal = firstDeal((item) => item.status === "new")
    await client.patch(`/deals/${deal.id}`, {
      amount: 500_00,
      version: deal.version,
    })
    const failure = await failureOf(
      client.patch(`/deals/${deal.id}`, {
        status: "negotiation",
        version: deal.version,
      }),
    )
    expect(failure.status).toBe(409)
    expect(failure.current).toMatchObject({
      id: deal.id,
      status: "new",
      amount: 500_00,
      version: deal.version + 1,
    })
  })

  it("сума дробом чи від'ємна — 422 на полі суми", async () => {
    const deal = firstDeal(() => true)
    for (const amount of [10.5, -100]) {
      const failure = await failureOf(
        client.patch(`/deals/${deal.id}`, { amount, version: deal.version }),
      )
      expect(failure.status).toBe(422)
      expect(failure.fieldErrors?.amount).toBeDefined()
    }
  })

  it("невідоме джерело ліда — 422, `null` — не вказано", async () => {
    const failure = await failureOf(
      client.post("/leads", { name: "Тест", source: "billboard" }),
    )
    expect(failure.status).toBe(422)
    expect(failure.fieldErrors?.source).toBeDefined()
    const created = await client.post<Lead>("/leads", {
      name: "Тест",
      source: null,
    })
    expect(created).toMatchObject({ source: null, status: "new" })
  })

  it("на «Свої» людина бачить лише свої угоди й ліди, нова — її", async () => {
    signInMock("own")
    const deals = await client.get<List<Deal>>("/deals", {
      query: new URLSearchParams({ perPage: "100" }),
    })
    expect(deals.data.every((deal) => deal.responsibleId === "own")).toBe(true)
    expect(deals.total).toBe(
      mocks.db.deals.all().filter((deal) => deal.responsibleId === "own")
        .length,
    )
    const leads = await client.get<List<Lead>>("/leads", {
      query: new URLSearchParams({ perPage: "100" }),
    })
    expect(leads.data.every((lead) => lead.responsibleId === "own")).toBe(true)
    const created = await client.post<Deal>("/deals", { title: "Своя угода" })
    expect(created.responsibleId).toBe("own")
  })

  it("пошук лідів — за іменем і назвою компанії", async () => {
    const lead = mocks.db.leads
      .all()
      .find((item) => item.organizationName !== "")
    if (!lead) throw new Error("no lead with a company")
    const byCompany = await client.get<List<Lead>>("/leads", {
      query: new URLSearchParams({ q: lead.organizationName }),
    })
    expect(byCompany.data.map((item) => item.id)).toContain(lead.id)
  })
})
