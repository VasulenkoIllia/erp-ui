/**
 * Рахунки модуля K2 для перевірки бекенду (`tools/conformance`, ADR-0126): рахунок клієнта разом із
 * кредит-нотами на його підставі. Клієнти — ресурс проекту, опис якого дає його модуль:
 *
 *   resources: [...contactsConformance, ...invoicesConformance({ clients: organizationProbe })]
 *
 * Рядки й знижку документа до тіла додає сам набір (`hasLines`): їхній формат спільний (ADR-0056).
 */
import {
  CREATE_CREDIT_NOTE,
  creditNoteCardSchemaFor,
  INVOICE_TRANSITIONS,
  invoiceCardSchemaFor,
  INVOICES,
  invoiceSchemaFor,
} from "./contract"

/** Створити запис іншого ресурсу за його описом: дає набір перевірки. */
interface RelatedRecords<Probe> {
  readonly created: (
    probe: Probe,
    text: string,
  ) => Promise<{ readonly id: string }>
}

const party = (name: string) => ({
  kind: "legal",
  name,
  code: "30303030",
  vatIpn: "",
  iban: "",
  bankName: "",
  address: "Київ",
  phone: "",
  email: "",
  signerPosition: "Директор",
  signerName: "Коваль Олена Вікторівна",
  representedBy: "",
  basis: "Статуту",
})

export const invoiceProbeFor = <Clients>(clients: Clients) => ({
  resource: INVOICES,
  schema: invoiceSchemaFor(),
  cardSchema: invoiceCardSchemaFor(),
  textField: "clientName",
  requiredField: "clientId",
  links: { clientId: clients },
  bulk: ["submit", "cancel", "delete"],
  create: (clientName: string) => ({
    date: "2025-03-10",
    dueDate: "2025-03-20",
    clientName,
    currency: "UAH",
    supplier: party("ТОВ «Перевірка»"),
    buyer: party(clientName),
  }),
  prepare: async (records: RelatedRecords<Clients>, clientName: string) => ({
    clientId: (await records.created(clients, clientName)).id,
  }),
  document: {
    transitions: INVOICE_TRANSITIONS,
    totalField: "total",
    dueField: "dueDate",
    hasLines: true,
    isAccounting: true,
    hasExchange: true,
    creates: { [CREATE_CREDIT_NOTE]: { schema: creditNoteCardSchemaFor() } },
  },
})

export const invoicesConformance = <Clients>({
  clients,
}: {
  /** Опис ресурсу клієнтів: `organizationProbe` модуля B1 чи свій. */
  readonly clients: Clients
}) => [invoiceProbeFor(clients)]
