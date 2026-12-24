/**
 * Оплати модуля K4 для перевірки бекенду (`tools/conformance`, ADR-0126). Оплаті потрібен виставлений рахунок:
 * опис рахунку дає модуль K2.
 *
 *   const invoices = invoiceProbeFor(organizationProbe)
 *   resources: [...contactsConformance, invoices, ...paymentsConformance({ invoices })]
 *
 * Повернень (`sales-refunds`) набір окремо не створює: їм потрібен рахунок із переплатою.
 */
import {
  DEFAULT_PAYMENT_METHOD,
  PAYMENT_TRANSITIONS,
  PAYMENTS,
  paymentSchemaFor,
} from "./contract"

/** Рахунок, яким його бачить опис: шапка з клієнтом, валютою й сумою. */
interface RelatedRecord {
  readonly id: string
  readonly version: number
  readonly [field: string]: unknown
}

/** Створити запис іншого ресурсу й виконати дію над ним: дає набір перевірки. */
interface RelatedRecords<Probe> {
  readonly created: (
    probe: Probe,
    text: string,
    extra?: Readonly<Record<string, unknown>>,
  ) => Promise<RelatedRecord>
  readonly run: (
    probe: Probe,
    record: RelatedRecord,
    action: string,
  ) => Promise<RelatedRecord>
}

export const paymentProbeFor = <Invoices>(invoices: Invoices) => ({
  resource: PAYMENTS,
  schema: paymentSchemaFor(),
  // Назву клієнта сервер бере з рахунку: у тілі оплати її немає.
  textField: "clientName",
  requiredField: "clientId",
  requestField: "requestId",
  nullableField: { name: "reference", value: "Платіжка № 17" },
  permanent: true,
  unchangeable: true,
  create: () => ({
    date: "2025-03-12",
    method: DEFAULT_PAYMENT_METHOD,
    reference: null,
  }),
  /** Новий виставлений рахунок клієнта в тій валюті, якої хоче сценарій; оплата гасить його повністю. */
  prepare: async (
    records: RelatedRecords<Invoices>,
    clientName: string,
    wanted: Readonly<Record<string, unknown>>,
  ) => {
    const draft = await records.created(
      invoices,
      clientName,
      wanted.currency === undefined ? {} : { currency: wanted.currency },
    )
    const { id, clientId, currency, total } = await records.run(
      invoices,
      draft,
      "submit",
    )
    return {
      requestId: crypto.randomUUID(),
      clientId,
      currency,
      amount: total,
      allocations: [{ invoiceId: id, amount: total }],
    }
  },
  document: {
    transitions: PAYMENT_TRANSITIONS,
    totalField: "amount",
    isBornSubmitted: true,
    isAccounting: true,
    hasExchange: true,
    pays: invoices,
  },
})

export const paymentsConformance = <Invoices>({
  invoices,
}: {
  /** Опис рахунку: `invoiceProbeFor(…)` модуля K2 чи свій. */
  readonly invoices: Invoices
}) => [paymentProbeFor(invoices)]
