import { addDays } from "@/registry/lib/dates"
import { mockCompanyToday } from "@/registry/lib/mock-company"
import type { MockTrashBin } from "@/registry/lib/mock-trash"
import { mockCreatedDocument } from "@/registry/lib/mock-transitions"
import type { MockResourceDb } from "@/registry/lib/mocks"
import type {
  Contact,
  OrganizationCard,
} from "@/registry/modules/B1-contacts/contract"
import type { Deal } from "@/registry/modules/B2-deals"
import {
  createDealsMocks,
  leadConversionTarget,
} from "@/registry/modules/B2-deals/mocks"
import type { QuoteCard } from "@/registry/modules/B3-sales"
import { NEW_DUE_DAYS } from "@/registry/modules/B3-sales/mock-links"
import type { Reason } from "@/registry/modules/A6-dictionaries"

import { COMPANY_PROFILES } from "./team"

/** Хто веде угоди й ліди першої компанії демо: по черзі. */
const ZORIANA_SALES = ["u-olena", "u-ivan", "u-marta"] as const

/** Компанія запису № i: десятий — друга компанія. */
const companyOf = (index: number) => (index === 9 ? "kovalenko" : "zoriana")

/** Відповідальний (ADR-0039): у першій компанії — по черзі Олена, Іван і Марта, у другій — Олена. */
const responsibleOf = (index: number, companyId: string | null) =>
  companyId === "zoriana"
    ? (ZORIANA_SALES[index % ZORIANA_SALES.length] ?? null)
    : "u-olena"

/** Клієнти — організації модуля B1 своєї компанії: першої по черзі, другої — ФОП Коваленко має одну. */
const ZORIANA_CLIENTS = ["org-001", "org-002", "org-003", "org-004"] as const
const clientOf = (index: number, companyId: string | null) =>
  companyId === "zoriana"
    ? (ZORIANA_CLIENTS[index % ZORIANA_CLIENTS.length] ?? null)
    : "org-005"

/** Причина програшу засіву: «Немає бюджету» довідника A6 компанії угоди. */
const lostReasonOf = (_index: number, companyId: string | null) =>
  companyId ? `no-budget-${companyId}` : "no-budget"

/** Сума угоди — у базовій валюті компанії: у ній і пропозиція з угоди. */
const baseCurrencyOf = (companyId: string | null | undefined) =>
  (companyId ? COMPANY_PROFILES[companyId]?.baseCurrency : null) ?? "UAH"

/** Сховища інших модулів демо, з якими працюють конвертація ліда, пропозиція з угоди й причина програшу. */
export interface DemoDealsSources {
  readonly bin: MockTrashBin
  readonly organizations: MockResourceDb<OrganizationCard>
  readonly contacts: MockResourceDb<Contact>
  readonly reasons: MockResourceDb<Reason>
  readonly quotes: MockResourceDb<QuoteCard>
}

/**
 * Модуль B2 «Ліди й угоди» в демо (ADR-0116, ADR-0117): угоди воронки й ліди команди; видалене — у кошик застосунку.
 * Конвертація ліда створює організацію й контакт B1, пропозиція з угоди — чернетку пропозиції B3, причини програшу —
 * довідник A6.
 */
export function createDemoDeals({
  bin,
  organizations,
  contacts,
  reasons,
  quotes,
}: DemoDealsSources) {
  // Клієнт — організація компанії угоди; не знайшли — порожня назва, і сховище пропозицій відмовить 422 `clientName`.
  const clientName = (deal: Deal) =>
    organizations
      .all()
      .find(
        ({ id, companyId }) =>
          id === deal.clientId && companyId === deal.companyId,
      )?.name ?? ""
  return createDealsMocks({
    companyOf,
    responsibleOf,
    clientOf,
    clientRecords: organizations,
    lostReasonOf,
    trash: { bin },
    reasons: {
      find: (id, companyId) =>
        reasons
          .all()
          .find((reason) => reason.id === id && reason.companyId === companyId),
    },
    conversion: {
      contacts: leadConversionTarget({
        resource: "contacts",
        db: contacts,
        body: (lead, { clientId }) => ({
          name: lead.name,
          position: "",
          organizationId: clientId,
          phone: lead.phone,
          email: lead.email,
        }),
      }),
      clients: leadConversionTarget({
        resource: "organizations",
        db: organizations,
        body: (lead) => ({
          name: lead.organizationName,
          type: "legal",
          code: "",
          phone: lead.phone,
          email: lead.email,
          city: "",
        }),
      }),
    },
    quotes: mockCreatedDocument<Deal, QuoteCard>({
      resource: "quotes",
      db: quotes,
      body: (deal) => {
        const today = mockCompanyToday(deal.companyId)
        return {
          clientId: deal.clientId,
          clientName: clientName(deal),
          currency: baseCurrencyOf(deal.companyId),
          date: today,
          validUntil: addDays(today, NEW_DUE_DAYS.quotes),
          lines: [],
          discountPercent: 0,
          discountAmount: 0,
          status: "draft",
        }
      },
    }),
  })
}
