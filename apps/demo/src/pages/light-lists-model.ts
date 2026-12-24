import type {
  RecordSearchPage,
  RecordSource,
} from "@/registry/lib/record-source"
import type { RequestFailure } from "@/registry/lib/request-failure"
import type { FilterValue } from "@/registry/lib/api"
import type { DataTableSort } from "@/registry/lib/data-table-core"
import type { BulkSelection } from "@/registry/lib/jobs"
import { useDemoTranslation } from "@/i18n"
import { ukLightListsPage } from "@/i18n/pages"

export const useLightListsT = () =>
  useDemoTranslation([ukLightListsPage], { keyPrefix: "lightListsPage" }).t

/** Демо-сервер проекту (ADR-0120): дані й правила — у сторінці, `id` — числа, як у багатьох власних базах. */
const SERVER_DELAY_MS = 400
export const wait = (signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, SERVER_DELAY_MS)
    signal?.addEventListener("abort", () => {
      clearTimeout(timer)
      reject(new DOMException("Aborted", "AbortError"))
    })
  })

export interface Client {
  id: number
  name: string
  city: string
}

const COMPANIES = [
  "ТОВ «Агросвіт»",
  "ФОП Коваленко",
  "ТОВ «Ромашка»",
  "ПП «Карпати Ліс»",
  "ТОВ «Дніпро Метал»",
  "ФОП Шевчук",
  "ТОВ «Полісся Трейд»",
  "ТОВ «Чорномор Логістик»",
]
const CITIES = ["Київ", "Львів", "Одеса", "Дніпро", "Харків", "Полтава"]
const CLIENT_COUNT = 48

const clients: Client[] = Array.from({ length: CLIENT_COUNT }, (_, index) => {
  const branch = Math.floor(index / COMPANIES.length)
  const name = COMPANIES[index % COMPANIES.length] ?? ""
  return {
    id: index + 1,
    name: branch ? `${name}, філія ${String(branch)}` : name,
    city: CITIES[index % CITIES.length] ?? "",
  }
})

export const clientById = (id: number) =>
  clients.find((client) => client.id === id)

/** «Створити новий»: у проекті — своя форма й запит. */
export async function createClient(name: string): Promise<Client> {
  await wait()
  const client = { id: clients.length + 1, name, city: CITIES[0] ?? "" }
  clients.push(client)
  return client
}

/** Як поводиться «сервер» довідника. */
export const SOURCE_MODES = ["works", "empty", "failing", "offline"] as const
export type SourceMode = (typeof SOURCE_MODES)[number]

function respond(mode: SourceMode) {
  if (mode === "offline") throw new TypeError("Failed to fetch")
  if (mode === "failing") throw new Error("HTTP 500")
}

function findClients(query: string, limit: number): RecordSearchPage<Client> {
  const text = query.toLocaleLowerCase("uk")
  const found = clients.filter((client) =>
    client.name.toLocaleLowerCase("uk").includes(text),
  )
  return { records: found.slice(0, limit), total: found.length }
}

const clientSource = (mode: SourceMode): RecordSource<Client> => ({
  search: async (query, { limit, signal }) => {
    await wait(signal)
    respond(mode)
    return mode === "empty"
      ? { records: [], total: 0 }
      : findClients(query, limit)
  },
  load: async (ids, { signal }) => {
    await wait(signal)
    respond(mode)
    return clients.filter((client) => ids.includes(String(client.id)))
  },
  label: (client) => client.name,
  description: (client) => client.city,
})

/** Один опис на довідник — константою: ним користуються й поле, і фільтр списку. */
export const CLIENTS: Record<SourceMode, RecordSource<Client>> = {
  works: clientSource("works"),
  empty: clientSource("empty"),
  failing: clientSource("failing"),
  offline: clientSource("offline"),
}

export const INVOICE_STATUSES = ["draft", "sent", "overdue", "paid"] as const
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number]

export interface Invoice {
  id: number
  number: string
  clientId: number
  date: string
  /** Копійки. */
  amount: number
  status: InvoiceStatus
  /** Коли закріпили, мс; 0 — не закріплено. */
  pinnedAt: number
}

const INVOICE_COUNT = 57
const DAYS_IN_MONTH = 28

export const demoInvoices = (): Invoice[] =>
  Array.from({ length: INVOICE_COUNT }, (_, index) => ({
    id: index + 1,
    number: `Р-${String(index + 1).padStart(4, "0")}`,
    clientId: ((index * 5) % COMPANIES.length) + 1,
    date: `2026-${String((index % 12) + 1).padStart(2, "0")}-${String(((index * 7) % DAYS_IN_MONTH) + 1).padStart(2, "0")}`,
    amount: 125_000 + ((index * 73_300) % 4_800_000),
    status: INVOICE_STATUSES[index % INVOICE_STATUSES.length] ?? "draft",
    pinnedAt: 0,
  }))

export type InvoiceFilter = Record<string, FilterValue>

const oneOf = (filter: FilterValue, value: string | number) =>
  filter === undefined ||
  filter === null ||
  [filter].flat().map(String).includes(String(value))

/** Так сервер проекту читає плоский фільтр кіта: `status`, `client`, `date_gte`, `amount_lte`, `q`. */
function matches(invoice: Invoice, filter: InvoiceFilter): boolean {
  const { q, status, client, date_gte, date_lte, amount_gte, amount_lte } =
    filter
  const text = typeof q === "string" ? q.toLocaleLowerCase("uk") : ""
  const clientName = clientById(invoice.clientId)?.name ?? ""
  return (
    oneOf(status, invoice.status) &&
    oneOf(client, invoice.clientId) &&
    (typeof date_gte !== "string" || invoice.date >= date_gte) &&
    (typeof date_lte !== "string" || invoice.date <= date_lte) &&
    (typeof amount_gte !== "number" || invoice.amount >= amount_gte) &&
    (typeof amount_lte !== "number" || invoice.amount <= amount_lte) &&
    `${invoice.number} ${clientName}`.toLocaleLowerCase("uk").includes(text)
  )
}

const SORT_KEYS: Record<string, (invoice: Invoice) => string | number> = {
  number: (invoice) => invoice.number,
  date: (invoice) => invoice.date,
  amount: (invoice) => invoice.amount,
}

/** Список «сервера»: фільтр, сортування, закріплені — першим блоком у порядку закріплення. */
export function selectInvoices(
  invoices: readonly Invoice[],
  filter: InvoiceFilter,
  sort: DataTableSort,
): Invoice[] {
  const key = SORT_KEYS[sort.field] ?? ((invoice: Invoice) => invoice.id)
  const direction = sort.order === "DESC" ? -1 : 1
  return invoices
    .filter((invoice) => matches(invoice, filter))
    .sort((a, b) => {
      if (a.pinnedAt || b.pinnedAt)
        return (a.pinnedAt || Infinity) - (b.pinnedAt || Infinity)
      return (key(a) < key(b) ? -1 : 1) * direction
    })
}

/** Записи масової дії: названі за `id` чи всі за фільтром, крім знятих. */
export function selectionTargets(
  invoices: readonly Invoice[],
  target: BulkSelection,
): Invoice[] {
  if ("ids" in target)
    return invoices.filter((invoice) => target.ids.includes(String(invoice.id)))
  return invoices.filter(
    (invoice) =>
      matches(invoice, target.filter) &&
      !target.exclude?.includes(String(invoice.id)),
  )
}

/** Як сервер відповідає на масову дію. */
export const BULK_MODES = ["reasons", "numbers", "offline", "message"] as const
export type BulkMode = (typeof BULK_MODES)[number]

export const PIN_LIMIT = 3

/** Своя межа проекту — текстом мовою інтерфейсу. */
export const messageFailure = (message: string): RequestFailure => ({
  kind: "message",
  message,
})
