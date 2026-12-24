/**
 * Пропозиції й замовлення модуля B3 для перевірки бекенду (`tools/conformance`, ADR-0126). Клієнти — ресурс
 * проекту, опис якого дає його модуль; рахунок із замовлення — коли проект має модуль K2:
 *
 *   ...salesConformance({ clients: organizationProbe, invoiceCard: invoiceCardSchemaFor() })
 *
 * Рядки й знижку документа до тіла додає сам набір (`hasLines`): їхній формат спільний (ADR-0056).
 */
import {
  CREATE_INVOICE,
  CREATE_ORDER,
  ORDER_TRANSITIONS,
  orderCardSchemaFor,
  ORDERS,
  orderSchemaFor,
  QUOTE_TRANSITIONS,
  quoteCardSchemaFor,
  QUOTES,
  quoteSchemaFor,
} from "./contract"

/** Створити запис іншого ресурсу за його описом: дає набір перевірки. */
interface RelatedRecords<Probe> {
  readonly created: (
    probe: Probe,
    text: string,
  ) => Promise<{ readonly id: string }>
}

const DATE = "2025-03-10"
const DUE_DATE = "2025-03-20"

/** Спільне пропозиції й замовлення: шапка, клієнт, рядки. */
const saleOf = <Clients>(clients: Clients, dueField: string) => ({
  textField: "clientName",
  requiredField: "clientId",
  links: { clientId: clients },
  create: (clientName: string) => ({
    date: DATE,
    [dueField]: DUE_DATE,
    clientName,
    currency: "UAH",
  }),
  prepare: async (records: RelatedRecords<Clients>, clientName: string) => ({
    clientId: (await records.created(clients, clientName)).id,
  }),
})

export const quoteProbeFor = <Clients>(clients: Clients) => ({
  ...saleOf(clients, "validUntil"),
  resource: QUOTES,
  schema: quoteSchemaFor(),
  cardSchema: quoteCardSchemaFor(),
  bulk: ["submit", "cancel", "delete"],
  document: {
    transitions: QUOTE_TRANSITIONS,
    totalField: "total",
    dueField: "validUntil",
    hasLines: true,
    creates: { [CREATE_ORDER]: { schema: orderCardSchemaFor(), isOnce: true } },
  },
})

export const orderProbeFor = <Clients, InvoiceCard>(
  clients: Clients,
  invoiceCard?: InvoiceCard,
) => ({
  ...saleOf(clients, "dueDate"),
  resource: ORDERS,
  schema: orderSchemaFor(),
  cardSchema: orderCardSchemaFor(),
  bulk: ["submit", "complete", "cancel", "delete"],
  document: {
    // Без модуля K2 дії «Виставити рахунок» у проекті немає.
    transitions: ORDER_TRANSITIONS.filter(
      ({ id }) => id !== CREATE_INVOICE || invoiceCard !== undefined,
    ),
    totalField: "total",
    dueField: "dueDate",
    hasLines: true,
    ...(invoiceCard === undefined
      ? {}
      : {
          creates: { [CREATE_INVOICE]: { schema: invoiceCard, isOnce: true } },
        }),
  },
})

export const salesConformance = <Clients, InvoiceCard = never>({
  clients,
  invoiceCard,
}: {
  /** Опис ресурсу клієнтів: `organizationProbe` модуля B1 чи свій. */
  readonly clients: Clients
  /** Схема картки рахунку модуля K2 (`invoiceCardSchemaFor()`): рахунок із замовлення. */
  readonly invoiceCard?: InvoiceCard
}) => [quoteProbeFor(clients), orderProbeFor(clients, invoiceCard)]
