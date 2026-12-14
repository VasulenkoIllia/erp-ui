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
import { z } from "zod"

import {
  COMPANY_HEADER,
  createApiClient,
  isApiError,
  recordBaseSchema,
} from "@/registry/lib/api"
import { setCompanyId } from "@/registry/lib/company-scope"
import { DOCUMENT_STATES } from "@/registry/lib/document-lifecycle"
import { resetScenarios } from "@/registry/lib/mock-scenarios"
import { mockCreatedDocument } from "@/registry/lib/mock-transitions"
import {
  createPlatformHandlers,
  createResourceHandlers,
  signInMock,
  type MockUser,
} from "@/registry/lib/mocks"
import type {
  Deal,
  Lead,
  LeadConversion,
  LeadConversionRequest,
} from "@/registry/modules/B2-deals/contract"
import {
  createDealsMocks,
  leadConversionTarget,
  type DealsMockReason,
} from "@/registry/modules/B2-deals/mocks"

/**
 * Крок B2b (ADR-0117), моки модуля B2: конвертація ліда не створює дублікатів при повторі, інше тіло з тим самим
 * ключем — 409, конвертований лід — 403 `linked`; пропозиція з угоди одна; угода в «Програно» — лише з причиною
 * потрібного виду, коментар — коли причина його вимагає, інша стадія очищує причину.
 */
const BASE = "http://erp-deals-conversion.test/api/v1"
const COMPANY = "c1"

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
  person("boss", [
    "deals:*",
    "leads:*",
    "contacts:*",
    "organizations:*",
    "quotes:*",
  ]),
  // Конвертує, але контактів не створює: лише вибирає наявний.
  person("picker", ["deals:*", "leads:*", "contacts:read", "organizations:*"]),
  // Угоди веде, а пропозицій не створює.
  person("seller", ["deals:*", "quotes:read"]),
]

const partySchema = recordBaseSchema.extend({
  companyId: z.string().nullable().optional(),
  responsibleId: z.string().nullable().optional(),
  name: z.string().trim().min(1),
})
const contacts = createResourceHandlers({
  resource: "contacts",
  schema: partySchema,
  data: [{ id: "contact-1", version: 1, companyId: COMPANY, name: "Олена" }],
  baseUrl: BASE,
})
const organizations = createResourceHandlers({
  resource: "organizations",
  schema: partySchema,
  data: [{ id: "org-1", version: 1, companyId: COMPANY, name: "ТОВ «Клієнт»" }],
  baseUrl: BASE,
})
const quoteSchema = recordBaseSchema.extend({
  companyId: z.string().nullable().optional(),
  clientId: z.string().min(1),
  status: z.string(),
  docStatus: z.enum(DOCUMENT_STATES),
})
const quotes = createResourceHandlers({
  resource: "quotes",
  schema: quoteSchema,
  data: [] as z.infer<typeof quoteSchema>[],
  baseUrl: BASE,
})

/** Довідник причин: дві причини програшу, одна вимагає коментаря, і причина скасування іншого виду. */
const REASONS: Record<string, DealsMockReason> = {
  "no-budget": { kind: "reject", commentRequired: false, active: true },
  other: { kind: "reject", commentRequired: true, active: true },
  "changed-mind": { kind: "cancel", commentRequired: false, active: true },
  archived: { kind: "reject", commentRequired: false, active: false },
}

const mocks = createDealsMocks({
  baseUrl: BASE,
  today: "2026-12-01",
  companyOf: () => COMPANY,
  responsibleOf: () => "boss",
  clientOf: (index) => (index % 2 ? "org-1" : null),
  lostReasonOf: () => "no-budget",
  reasons: {
    find: (id, companyId) => (companyId === COMPANY ? REASONS[id] : undefined),
  },
  conversion: {
    contacts: leadConversionTarget({
      resource: "contacts",
      db: contacts.db,
      body: (lead) => ({ name: lead.name }),
    }),
    clients: leadConversionTarget({
      resource: "organizations",
      db: organizations.db,
      body: (lead) => ({ name: lead.organizationName }),
    }),
  },
  quotes: mockCreatedDocument<Deal, z.infer<typeof quoteSchema>>({
    resource: "quotes",
    db: quotes.db,
    body: (deal) => ({ clientId: deal.clientId, status: "draft" }),
  }),
})
const server = setupServer(
  ...createPlatformHandlers({ users, baseUrl: BASE }),
  ...contacts.handlers,
  ...organizations.handlers,
  ...quotes.handlers,
  ...mocks.handlers,
)
const client = createApiClient({ baseUrl: BASE, getLanguage: () => "uk" })

const failureOf = async (promise: Promise<unknown>) => {
  const error: unknown = await promise.catch((caught: unknown) => caught)
  if (!isApiError(error)) throw new Error("expected ApiError")
  return error
}
const openLead = (filter: (lead: Lead) => boolean = () => true) => {
  const lead = mocks.db.leads
    .all()
    .find((item) => item.organizationName !== "" && filter(item))
  if (!lead) throw new Error("no lead with a company in the seed")
  return lead
}
const firstDeal = (filter: (deal: Deal) => boolean) => {
  const deal = mocks.db.deals.all().find(filter)
  if (!deal) throw new Error("no deal in the seed")
  return deal
}
const conversionOf = (
  lead: Lead,
  changes: Partial<LeadConversionRequest> = {},
): LeadConversionRequest => ({
  requestId: `request-${lead.id}`,
  leadId: lead.id,
  version: lead.version,
  contact: { mode: "new" },
  client: { mode: "new" },
  deal: {
    title: `Угода з ліда ${lead.name}`,
    amount: 1_000_00,
    closeDate: null,
  },
  ...changes,
})
/** Позначки дій картки (ADR-0037): `linked` — запис уже дав документ. */
type Denied = { deniedActions?: Readonly<Record<string, string>> }

const counts = () => ({
  contacts: contacts.db.all().length,
  organizations: organizations.db.all().length,
  deals: mocks.db.deals.all().length,
})

describe("модуль B2: конвертація ліда, пропозиція з угоди й причина програшу", () => {
  beforeAll(() => {
    server.listen({ onUnhandledFrame: "error" })
  })
  beforeEach(() => {
    localStorage.clear()
    for (const db of [contacts.db, organizations.db, quotes.db]) db.reset()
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

  it("конвертація створює клієнта, контакт і угоду, лід — кваліфікований з посиланнями", async () => {
    const lead = openLead()
    const before = counts()
    const conversion = await client.post<LeadConversion>(
      "/leads/conversions",
      conversionOf(lead),
    )
    expect(counts()).toEqual({
      contacts: before.contacts + 1,
      organizations: before.organizations + 1,
      deals: before.deals + 1,
    })
    const deal = mocks.db.deals.all().find(({ id }) => id === conversion.dealId)
    expect(deal).toMatchObject({
      status: "new",
      clientId: conversion.clientId,
      amount: 1_000_00,
    })
    const saved = await client.get<Lead & Denied>(`/leads/${lead.id}`)
    expect(saved).toMatchObject({
      status: "qualified",
      contactId: conversion.contactId,
      clientId: conversion.clientId,
      dealId: conversion.dealId,
      convertedAt: conversion.createdAt,
      version: lead.version + 1,
    })
    expect(saved.deniedActions?.convert).toBe("linked")
  })

  it("повтор із тим самим ключем і тілом — та сама конвертація без нових записів", async () => {
    const lead = openLead()
    const body = conversionOf(lead)
    const first = await client.post<LeadConversion>("/leads/conversions", body)
    const after = counts()
    const again = await client.post<LeadConversion>("/leads/conversions", body)
    expect(again).toEqual(first)
    expect(counts()).toEqual(after)
  })

  it("той самий ключ з іншим тілом — 409, новий ключ на конвертованому ліді — 403", async () => {
    const lead = openLead()
    await client.post("/leads/conversions", conversionOf(lead))
    const reused = await failureOf(
      client.post("/leads/conversions", conversionOf(lead, { deal: null })),
    )
    expect(reused.status).toBe(409)
    expect(reused.code).toBe("request_id_reused")
    const converted = await client.get<Lead>(`/leads/${lead.id}`)
    const denied = await failureOf(
      client.post(
        "/leads/conversions",
        conversionOf(converted, { requestId: "another-request" }),
      ),
    )
    expect(denied.status).toBe(403)
  })

  it("порядок відмов: невідомий лід — 404, конвертований — 403, обидва раніше за 422 тіла; не JSON — 422", async () => {
    const missing = await failureOf(
      client.post("/leads/conversions", {
        requestId: "request-missing",
        leadId: "lead-missing",
      }),
    )
    expect(missing.status).toBe(404)
    const lead = openLead()
    await client.post("/leads/conversions", conversionOf(lead))
    const denied = await failureOf(
      client.post("/leads/conversions", {
        requestId: "request-incomplete",
        leadId: lead.id,
      }),
    )
    expect(denied.status).toBe(403)
    const broken = await fetch(`${BASE}/leads/conversions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [COMPANY_HEADER]: COMPANY,
      },
      body: "{",
    })
    expect(broken.status).toBe(422)
  })

  it("наявний контакт і клієнт без угоди — нових записів немає, чужий `id` — 422 з шляхом", async () => {
    const lead = openLead()
    const before = counts()
    const invalid = await failureOf(
      client.post(
        "/leads/conversions",
        conversionOf(lead, {
          contact: { mode: "existing", id: "contact-missing" },
          client: { mode: "existing", id: "org-missing" },
        }),
      ),
    )
    expect(invalid.status).toBe(422)
    expect(invalid.fieldErrors).toMatchObject({
      "contact.id": "invalid",
      "client.id": "invalid",
    })
    const conversion = await client.post<LeadConversion>(
      "/leads/conversions",
      conversionOf(lead, {
        requestId: "existing-records",
        contact: { mode: "existing", id: "contact-1" },
        client: { mode: "existing", id: "org-1" },
        deal: null,
      }),
    )
    expect(conversion).toMatchObject({
      contactId: "contact-1",
      clientId: "org-1",
      dealId: null,
    })
    expect(counts()).toEqual(before)
  })

  it("новий контакт без права створювати контакти — 403, вибір наявного проходить", async () => {
    signInMock("picker")
    const lead = openLead()
    const denied = await failureOf(
      client.post("/leads/conversions", conversionOf(lead)),
    )
    expect(denied.status).toBe(403)
    const conversion = await client.post<LeadConversion>(
      "/leads/conversions",
      conversionOf(lead, {
        requestId: "pick-contact",
        contact: { mode: "existing", id: "contact-1" },
      }),
    )
    expect(conversion.contactId).toBe("contact-1")
  })

  it("стара версія ліда — 409 з `current`, новий клієнт без назви компанії — 422", async () => {
    const lead = openLead()
    const stale = await failureOf(
      client.post(
        "/leads/conversions",
        conversionOf(lead, { version: lead.version + 5 }),
      ),
    )
    expect(stale.status).toBe(409)
    expect(stale.current).toMatchObject({ id: lead.id })
    const withoutCompany = mocks.db.leads
      .all()
      .find((item) => item.organizationName === "")
    if (!withoutCompany) throw new Error("no lead without a company")
    const nameless = await failureOf(
      client.post("/leads/conversions", conversionOf(withoutCompany)),
    )
    expect(nameless.status).toBe(422)
    expect(nameless.fieldErrors?.["client.mode"]).toBe("invalid")
  })

  it("пропозиція з угоди — чернетка з клієнтом угоди, друга — 403 `linked`", async () => {
    const deal = firstDeal((item) => item.clientId !== null)
    const quote = await client.post<{ id: string; clientId: string }>(
      `/deals/${deal.id}/quote`,
      { version: deal.version },
    )
    expect(quote).toMatchObject({ clientId: deal.clientId, docStatus: "draft" })
    const updated = await client.get<Deal & Denied>(`/deals/${deal.id}`)
    expect(updated).toMatchObject({
      quoteId: quote.id,
      version: deal.version + 1,
    })
    expect(updated.deniedActions?.quote).toBe("linked")
    const again = await failureOf(
      client.post(`/deals/${deal.id}/quote`, { version: updated.version }),
    )
    expect(again.status).toBe(403)
    expect(quotes.db.all()).toHaveLength(1)
  })

  it("пропозиція без клієнта — 422 `clientId`, без права на пропозиції — 403", async () => {
    const withoutClient = firstDeal((item) => item.clientId === null)
    const required = await failureOf(
      client.post(`/deals/${withoutClient.id}/quote`, {
        version: withoutClient.version,
      }),
    )
    expect(required.status).toBe(422)
    expect(required.fieldErrors?.clientId).toBe("required")
    signInMock("seller")
    const deal = firstDeal((item) => item.clientId !== null)
    const denied = await failureOf(
      client.post(`/deals/${deal.id}/quote`, { version: deal.version }),
    )
    expect(denied.status).toBe(403)
    expect(quotes.db.all()).toHaveLength(0)
  })

  it("«Програно» без причини, з причиною іншого виду чи вимкненою — 422", async () => {
    const deal = firstDeal((item) => item.status === "proposal")
    const move = (changes: Partial<Deal>) =>
      failureOf(
        client.patch(`/deals/${deal.id}`, {
          status: "lost",
          version: deal.version,
          ...changes,
        }),
      )
    expect((await move({})).fieldErrors?.lostReasonId).toBe("required")
    for (const lostReasonId of ["changed-mind", "archived", "unknown"])
      expect((await move({ lostReasonId })).fieldErrors?.lostReasonId).toBe(
        "invalid",
      )
    expect(
      (await move({ lostReasonId: "other" })).fieldErrors?.lostComment,
    ).toBe("required")
  })

  it("«Програно» з причиною зберігається, інша стадія очищує причину й коментар", async () => {
    const deal = firstDeal((item) => item.status === "proposal")
    const lost = await client.patch<Deal>(`/deals/${deal.id}`, {
      status: "lost",
      lostReasonId: "other",
      lostComment: "Обрали іншого постачальника",
      version: deal.version,
    })
    expect(lost).toMatchObject({
      status: "lost",
      lostReasonId: "other",
      lostComment: "Обрали іншого постачальника",
    })
    const reopened = await client.patch<Deal>(`/deals/${deal.id}`, {
      status: "negotiation",
      version: lost.version,
    })
    expect(reopened).toMatchObject({ lostReasonId: null, lostComment: "" })
  })
})
