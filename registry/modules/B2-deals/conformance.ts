/**
 * Угоди й ліди модуля B2 для перевірки бекенду (`tools/conformance`, ADR-0126). Клієнти — ресурс проекту, опис
 * якого дає його модуль. Конвертації ліда й пропозиції з угоди (ADR-0117) набір поки не перевіряє.
 *
 *   ...dealsConformance({ clients: organizationProbe })
 */
import {
  CLIENT_ID,
  DEALS,
  dealSchemaFor,
  LEADS,
  leadSchemaFor,
  RESPONSIBLE_ID,
} from "./contract"

export const dealProbeFor = <Clients>(clients: Clients) => ({
  resource: DEALS,
  schema: dealSchemaFor(),
  textField: "title",
  numberField: "amount",
  nullableField: { name: "closeDate", value: "2027-03-10" },
  responsibleField: RESPONSIBLE_ID,
  links: { [CLIENT_ID]: clients },
  pins: true,
  create: (title: string) => ({
    title,
    status: "negotiation",
    clientId: null,
    amount: 125_050,
    closeDate: "2027-02-01",
    description: "Угода з перевірки",
  }),
})

export const leadProbe = {
  resource: LEADS,
  schema: leadSchemaFor(),
  textField: "name",
  nullableField: { name: "source", value: "referral" },
  responsibleField: RESPONSIBLE_ID,
  pins: true,
  create: (name: string) => ({
    name,
    organizationName: "ТОВ «Перевірка»",
    phone: "+380441234567",
    email: "conformance@erp-ui.example",
    status: "in_progress",
    source: "call",
    description: "Лід з перевірки",
  }),
}

export const dealsConformance = <Clients>({
  clients,
}: {
  /** Опис ресурсу клієнтів: `organizationProbe` модуля B1 чи свій. */
  readonly clients: Clients
}) => [dealProbeFor(clients), leadProbe]
