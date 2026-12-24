import { createDocumentFlowHandlers } from "@/registry/lib/mock-document-flow"
import {
  createNumberingMocks,
  type MockNumberingSeriesSeed,
} from "@/registry/lib/mock-numbering"
import { createPeriodLockMocks } from "@/registry/lib/mock-period-lock"
import type { MockTrashBin } from "@/registry/lib/mock-trash"
import { ratesConformance } from "@/registry/modules/A1-company/conformance"
import { createCompanyMocks } from "@/registry/modules/A1-company/mocks"
import { organizationProbe } from "@/registry/modules/B1-contacts/conformance"
import type { createContactsMocks } from "@/registry/modules/B1-contacts/mocks"
import { dealsConformance } from "@/registry/modules/B2-deals/conformance"
import { createDealsMocks } from "@/registry/modules/B2-deals/mocks"
import { salesConformance } from "@/registry/modules/B3-sales/conformance"
import {
  createSalesMocks,
  salesNumberingSeeds,
} from "@/registry/modules/B3-sales/mocks"
import { tasksConformance } from "@/registry/modules/I1-tasks/conformance"
import { createTasksMocks } from "@/registry/modules/I1-tasks/mocks"
import { invoiceProbeFor } from "@/registry/modules/K2-invoices/conformance"
import { invoiceCardSchemaFor } from "@/registry/modules/K2-invoices/contract"
import {
  createInvoicesMocks,
  invoicePaymentSeed,
  invoicesNumberingSeeds,
} from "@/registry/modules/K2-invoices/mocks"
import { paymentsConformance } from "@/registry/modules/K4-payments/conformance"
import {
  createPaymentsMocks,
  paymentsNumberingSeeds,
} from "@/registry/modules/K4-payments/mocks"
import type { ResourceProbe } from "@/registry/tools/conformance/conformance-driver"
import {
  CONFORMANCE_COMPANIES,
  type ConformanceCompanyKey,
} from "@/registry/tools/conformance/conformance-seed"

/**
 * Модулі з документами й робочі модулі для самоперевірки набору (ADR-0126): зв'язані між собою, як у проекті, —
 * рахунок із замовлення, оплата за рахунком, курс компанії, спільні нумерація й закритий період.
 */
const invoices = invoiceProbeFor(organizationProbe)

export const moduleProbes: readonly ResourceProbe[] = [
  ...tasksConformance,
  ...dealsConformance({ clients: organizationProbe }),
  ...salesConformance({
    clients: organizationProbe,
    invoiceCard: invoiceCardSchemaFor(),
  }),
  invoices,
  ...paymentsConformance({ invoices }),
]

export const moduleRates = ratesConformance

const COMPANY_IDS: readonly ConformanceCompanyKey[] = ["north", "south"]

export function moduleHandlers({
  baseUrl,
  contacts,
  bin,
  series,
}: {
  readonly baseUrl: string
  readonly contacts: ReturnType<typeof createContactsMocks>
  readonly bin: MockTrashBin
  /** Серії ресурсів поза цими модулями. */
  readonly series: readonly MockNumberingSeriesSeed[]
}) {
  const trash = { bin }
  const clientRecords = contacts.db.organizations
  const company = createCompanyMocks({ baseUrl, companies: COMPANY_IDS })
  const rates = {
    baseCurrency: () => CONFORMANCE_COMPANIES.north.currency,
    rateOn: company.rateOn,
  }
  const fixtures = { companies: COMPANY_IDS }
  const invoiceFixtures = { ...fixtures, rates }
  const seeds = [
    salesNumberingSeeds(fixtures),
    invoicesNumberingSeeds(invoiceFixtures),
    paymentsNumberingSeeds({
      invoices: invoicePaymentSeed(invoiceFixtures),
      companies: COMPANY_IDS,
      rates,
    }),
  ]
  const numbering = createNumberingMocks({
    baseUrl,
    series: [...series, ...seeds.flatMap((seed) => seed.series)],
    counters: seeds.flatMap((seed) => seed.counters),
  })
  const periodLock = createPeriodLockMocks({ baseUrl })
  const shared = { baseUrl, numbering, clientRecords, trash }
  const salesInvoices = createInvoicesMocks({
    ...invoiceFixtures,
    ...shared,
    periodLock,
    releaseOrder: (removed) => {
      sales.releaseOrderInvoice(removed)
    },
    orderSlot: {
      isFree: (invoice) => sales.orderInvoiceSlot.isFree(invoice),
      claim: (invoice) => {
        sales.orderInvoiceSlot.claim(invoice)
      },
    },
    payments: {
      paidTotal: (invoiceId) => payments.paidTotal(invoiceId),
      refundedTotal: (invoiceId) => payments.refundedTotal(invoiceId),
    },
  })
  const payments = createPaymentsMocks({
    baseUrl,
    invoices: salesInvoices.forPayments,
    numbering,
    periodLock,
    rates,
  })
  const sales = createSalesMocks({
    ...fixtures,
    ...shared,
    invoices: {
      create: salesInvoices.fromOrder,
      hasActive: salesInvoices.hasActive,
    },
  })
  return [
    ...company.handlers,
    ...numbering.handlers,
    ...periodLock.handlers,
    ...createTasksMocks({ baseUrl, trash }).handlers,
    ...createDealsMocks({ baseUrl, trash, clientRecords }).handlers,
    ...createDocumentFlowHandlers({
      baseUrl,
      sources: [
        ...sales.flowSources,
        ...salesInvoices.flowSources,
        ...payments.flowSources,
      ],
    }),
    ...sales.handlers,
    ...salesInvoices.handlers,
    ...payments.handlers,
  ]
}
