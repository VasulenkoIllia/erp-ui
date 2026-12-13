import { describe, expect, it } from "vitest"

import { createDealsModule } from "@/registry/modules/B2-deals"
import {
  CLOSED_DEAL_STATUSES,
  CLOSED_LEAD_STATUSES,
  dealSchemaFor,
  isOpenDealStatus,
  isOpenLeadStatus,
  leadSchemaFor,
} from "@/registry/modules/B2-deals/contract"
import { createDealsFixtures } from "@/registry/modules/B2-deals/fixtures"

/** Крок B2a (ADR-0116): фабрика модуля B2, контракт угоди й ліда, засів. */

describe("модуль B2: фабрика", () => {
  it("адреси від basePath, кошик раніше за картку, адреса модуля веде на угоди, меню з правом читання", () => {
    const module = createDealsModule({ basePath: "/sales" })
    expect(module.id).toBe("B2")
    expect(module.paths.deal("d 1")).toBe("/sales/deals/d%201")
    expect(module.routes.map((route) => route.path)).toEqual([
      "/sales/deals",
      "/sales/deals/trash",
      "/sales/deals/:id",
      "/sales/leads",
      "/sales/leads/trash",
      "/sales/leads/:id",
      "/sales",
    ])
    expect(module.nav).toEqual([
      expect.objectContaining({
        href: "/sales/deals",
        access: { resource: "deals", action: "read" },
      }),
      expect.objectContaining({
        href: "/sales/leads",
        access: { resource: "leads", action: "read" },
      }),
    ])
    expect(module.resources.map((resource) => resource.name)).toEqual([
      "deals",
      "leads",
    ])
  })
})

describe("модуль B2: контракт", () => {
  it("угода: стадія `new`, без клієнта, суми й дати за замовчуванням", () => {
    expect(
      dealSchemaFor().parse({ id: "d", version: 1, title: " Угода " }),
    ).toMatchObject({
      title: "Угода",
      status: "new",
      clientId: null,
      amount: null,
      closeDate: null,
      description: "",
    })
  })

  it("дата закриття — лише календарний день", () => {
    const schema = dealSchemaFor()
    const base = { id: "d", version: 1, title: "У" }
    expect(
      schema.safeParse({ ...base, closeDate: "2026-12-01T10:00:00Z" }).success,
    ).toBe(false)
    expect(schema.safeParse({ ...base, closeDate: "2026-12-01" }).success).toBe(
      true,
    )
  })

  it("стадія й джерело розширення — у схемі; стадія розширення відкрита, закриті — лише модуля", () => {
    const deal = dealSchemaFor({
      statuses: {
        add: [{ id: "contract", label: { uk: "Договір" }, tone: "info" }],
      },
    })
    expect(
      deal.safeParse({ id: "d", version: 1, title: "У", status: "contract" })
        .success,
    ).toBe(true)
    expect(isOpenDealStatus("contract")).toBe(true)
    expect(CLOSED_DEAL_STATUSES.every((s) => !isOpenDealStatus(s))).toBe(true)
    expect(CLOSED_LEAD_STATUSES.every((s) => !isOpenLeadStatus(s))).toBe(true)

    const lead = leadSchemaFor({
      sources: {
        add: [{ id: "fair", label: { uk: "Ярмарок" }, tone: "neutral" }],
      },
    })
    expect(
      lead.parse({ id: "l", version: 1, name: "Л", source: "fair" }),
    ).toMatchObject({ source: "fair", status: "new", phone: "", email: "" })
    expect(lead.parse({ id: "l", version: 1, name: "Л" }).source).toBeNull()
  })
})

describe("модуль B2: засів", () => {
  it("uk і en — ті самі записи; суми цілі, дати від `today`", () => {
    const uk = createDealsFixtures({ locale: "uk", today: "2026-12-01" })
    const en = createDealsFixtures({ locale: "en", today: "2026-12-01" })
    expect(en.deals.map((deal) => deal.id)).toEqual(
      uk.deals.map((deal) => deal.id),
    )
    expect(new Set(uk.deals.map((deal) => deal.id)).size).toBe(uk.deals.length)
    expect(en.deals[0]?.title).not.toBe(uk.deals[0]?.title)
    expect(
      uk.deals.every(
        (deal) => deal.amount === null || Number.isInteger(deal.amount),
      ),
    ).toBe(true)
    expect(uk.deals.some((deal) => deal.closeDate?.startsWith("2026-12"))).toBe(
      true,
    )
    expect(uk.leads.length).toBeGreaterThan(0)
  })
})
