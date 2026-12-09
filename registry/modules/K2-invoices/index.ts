/**
 * Модуль K2 «Рахунки клієнтам» (SPEC §14, §17; ADR-0020, ADR-0025, ADR-0070, ADR-0072, ADR-0084) — точка
 * входу: розділи «Рахунки клієнтам», «Кредит-ноти» (кредит-ноту створює дія виставленого рахунку) і, з
 * оплатами модуля K4 й опцією `aging`, «Борги клієнтів» — старіння боргу за кошиками днів.
 *
 *   const invoicesModule = createInvoicesModule({
 *     basePath: "/finance",
 *     extension: invoicesExtension,
 *     clients: { resource: "organizations", labelField: "name", href: contactsModule.paths.organization },
 *     sources: { order: salesModule.paths.order, quote: salesModule.paths.quote },
 *     currencies: { resource: "currencies" },
 *     payments: { resource: "sales-payments", register: paymentsModule.paths.newPayment,
 *       href: paymentsModule.paths.payment },
 *   })
 *   <Routes>{invoicesModule.routes.map(…)}</Routes>  // чи useRoutes(invoicesModule.routes)
 *
 * Фабрика повертає маршрути React Router зі сторінками модуля (лінивими чанками, `Suspense` і межа
 * помилок — у застосунку), пункти навігації, ресурси для прав і моків і `preload` за адресою. Без
 * розширення модуль такий, як у демо кіта. Файли модуля в проекті не правляться: зміни під клієнта —
 * у файлі розширення (`src/extensions/K2-invoices.ts`). Моки — окремо, `./mocks` (`createInvoicesMocks`),
 * щоб MSW не потрапив у застосунок.
 */
import type { RaRecord } from "@/lib/ra-core"

import type { DocumentLineItem } from "@/components/erp/document-line-fields"
import { MODULE_ICONS } from "@/lib/icons"
import { lazyWithPreload, type PreloadableComponent } from "@/lib/lazy"
import {
  createModule,
  type ErpModule,
  type ModuleNavItemWithAccess,
} from "@/lib/module"

import { DEFAULT_AGING_BUCKETS, isAgingBuckets } from "./aging-buckets"
import type { InvoicesExtension } from "./extension"
import {
  InvoicesModuleContext,
  invoicesPaths,
  type InvoiceAging,
  type InvoiceClients,
  type InvoiceCurrencies,
  type InvoicePayments,
  type InvoiceSources,
  type InvoicesPaths,
} from "./module-context"
import {
  CREDIT_NOTES,
  INVOICES,
  INVOICES_RESOURCES,
  type InvoicesResource,
} from "./resources"

export type {
  CreditNoteActionId,
  CreditNoteColumnId,
  CreditNoteDocumentExtension,
  CreditNoteFieldId,
  CreditNoteFilterId,
  CreditNoteFormFieldId,
  CreditNoteIds,
  CreditNoteSectionId,
  CreditNoteSheetBlockId,
  CreditNoteTabId,
  InvoiceActionId,
  InvoiceBulkActionId,
  InvoiceColumnId,
  InvoiceDocumentExtension,
  InvoiceFieldId,
  InvoiceFilterId,
  InvoiceFormFieldId,
  InvoiceIds,
  InvoicesExtension,
  InvoiceSectionId,
  InvoiceSheetBlockId,
  InvoicesMessages,
  InvoicesMockExtension,
  InvoiceTabId,
} from "./extension"
export {
  invoicesPaths,
  type InvoiceAging,
  type InvoiceClients,
  type InvoiceCurrencies,
  type InvoicePayments,
  type InvoiceSources,
  type InvoicesPaths,
} from "./module-context"
export type { InvoicesResource } from "./resources"
// Типи для файлу розширення й компонентів слотів проекту: не з внутрішніх файлів модуля.
export type {
  CreditNote,
  CreditNoteCard,
  CreditNoteDetail,
  CreditNoteStatus,
  CreditNoteTransitionId,
  Invoice,
  InvoiceCard,
  InvoiceDetail,
  InvoiceStatus,
  InvoiceTransitionId,
} from "./contract"
export type { ExtensionField } from "@/lib/extension-fields"

export const INVOICES_MODULE_ID = "K2"

/** Пункт видно лише з правом читання ресурсу. */
export type InvoicesNavItem = ModuleNavItemWithAccess

export type InvoicesModule = ErpModule<
  typeof INVOICES_MODULE_ID,
  InvoicesPaths,
  InvoicesNavItem,
  InvoicesResource
>

export interface InvoicesModuleOptions<TItem extends RaRecord = RaRecord> {
  /** Початок адрес модуля: `""` — `/invoices`; `"/finance"` — `/finance/invoices`. */
  readonly basePath?: string
  /** Розширення проекту (ADR-0020). */
  readonly extension?: InvoicesExtension
  /**
   * Клієнти рахунків: ресурс із назвою (за замовчуванням `organizations` модуля B1), адреса картки
   * клієнта (`contactsModule.paths.organization`) і реквізити покупця з запису (`party`). Модуль не
   * імпортує інший модуль: лише назви ресурсів і шляхи.
   */
  readonly clients?: InvoiceClients
  /** Адреси карток пропозицій і замовлень модуля B3 для потоку документів (`salesModule.paths`). */
  readonly sources?: InvoiceSources
  /**
   * Валюти рахунку (ADR-0071): ресурс валют компанії (`currencies` модуля A1). Без опції рахунок у базовій
   * валюті компанії й поля «Валюта» у формі немає; з нею рахунок у валюті показує суму в базовій поруч.
   */
  readonly currencies?: InvoiceCurrencies
  /**
   * Оплати модуля K4 (ADR-0073): ресурс оплат, адреса нової оплати з рахунком і картки оплати
   * (`paymentsModule.paths`). З опцією на картці виставленого рахунку з боргом — «Зареєструвати оплату», а
   * в потоці документів — оплати з посиланням.
   */
  readonly payments?: InvoicePayments
  /**
   * «Борги клієнтів» — старіння боргу (ADR-0084): сторінка й пункт меню лише з `payments` і цією опцією, бо
   * бекенд має дати `GET /sales-invoices/aging`. `buckets` — межі кошиків, днів після «Сплатити до», за
   * замовчуванням `[30, 60, 90]` («Строк не настав», 1–30, 31–60, 61–90 і понад 90): від однієї до п'яти
   * цілих меж за зростанням, не більше 3650; інакше фабрика кидає помилку.
   */
  readonly aging?: InvoiceAging
  /** Вибір товару чи послуги в рядку з ресурсу проекту (`products`); без нього — вільний текст. */
  readonly lineItem?: DocumentLineItem<TItem>
}

const DEFAULT_CLIENTS: InvoiceClients = {
  resource: "organizations",
  labelField: "name",
  descriptionField: "code",
}

const PAGES = {
  list: lazyWithPreload(() =>
    import("./pages/invoice-list-page").then((m) => m.InvoicesListPage),
  ),
  record: lazyWithPreload(() =>
    import("./pages/invoice-record-page").then((m) => m.InvoicePage),
  ),
  form: lazyWithPreload(() =>
    import("./pages/invoice-form-page").then((m) => m.InvoiceFormPage),
  ),
  print: lazyWithPreload(() =>
    import("./pages/invoice-print-page").then((m) => m.InvoicePrintPage),
  ),
  creditNotes: lazyWithPreload(() =>
    import("./pages/credit-note-list-page").then((m) => m.CreditNotesListPage),
  ),
  invoicesTrash: lazyWithPreload(() =>
    import("./pages/invoice-trash-page").then((m) => m.InvoicesTrashPage),
  ),
  creditNotesTrash: lazyWithPreload(() =>
    import("./pages/invoice-trash-page").then((m) => m.CreditNotesTrashPage),
  ),
  creditNote: lazyWithPreload(() =>
    import("./pages/credit-note-record-page").then((m) => m.CreditNotePage),
  ),
  creditNoteForm: lazyWithPreload(() =>
    import("./pages/credit-note-form-page").then((m) => m.CreditNoteFormPage),
  ),
  creditNotePrint: lazyWithPreload(() =>
    import("./pages/credit-note-print-page").then((m) => m.CreditNotePrintPage),
  ),
  debts: lazyWithPreload(() =>
    import("./pages/debt-aging-page").then((m) => m.DebtAgingPage),
  ),
} satisfies Record<string, PreloadableComponent<object>>

const NO_EXTENSION: InvoicesExtension = {}
const NO_SOURCES: InvoiceSources = {}

export function createInvoicesModule<TItem extends RaRecord = RaRecord>({
  basePath = "",
  extension = NO_EXTENSION,
  clients = DEFAULT_CLIENTS,
  sources = NO_SOURCES,
  currencies,
  payments,
  aging,
  lineItem,
}: InvoicesModuleOptions<TItem> = {}): InvoicesModule {
  // Копія: межі масиву проекту, змінені після старту, не підмінять перевірених.
  const agingBuckets = [...(aging?.buckets ?? DEFAULT_AGING_BUCKETS)]
  // Хибні межі — помилка розробника проекту: голосно під час старту, а не 422 на сторінці.
  if (!isAgingBuckets(agingBuckets))
    throw new Error(
      `K2-invoices: aging.buckets must be 1 to 5 ascending whole days up to 3650, got [${agingBuckets.join(", ")}]`,
    )
  // Без оплат рахунок не має боргу (ADR-0073), без `aging` бекенд звіту не дає.
  const hasDebts = Boolean(payments && aging)
  const paths = invoicesPaths(basePath)
  const nav: InvoicesNavItem[] = [
    {
      id: "K2-invoices",
      label: {
        uk: "Рахунки клієнтам",
        en: "Customer invoices",
        ru: "Счета клиентам",
        de: "Kundenrechnungen",
      },
      href: paths.invoices,
      icon: MODULE_ICONS.K2,
      access: { resource: INVOICES, action: "read" },
    },
    {
      id: "K2-credit-notes",
      label: {
        uk: "Кредит-ноти",
        en: "Credit notes",
        ru: "Кредит-ноты",
        de: "Gutschriften",
      },
      href: paths.creditNotes,
      icon: MODULE_ICONS.K2,
      access: { resource: CREDIT_NOTES, action: "read" },
    },
  ]
  if (hasDebts)
    nav.push({
      id: "K2-debts",
      label: {
        uk: "Борги клієнтів",
        en: "Client debts",
        ru: "Долги клиентов",
        de: "Kundenforderungen",
      },
      href: paths.debts,
      icon: MODULE_ICONS.K2,
      access: { resource: INVOICES, action: "read" },
    })
  return createModule({
    id: INVOICES_MODULE_ID,
    basePath,
    paths,
    pages: [
      { path: paths.invoices, page: PAGES.list },
      { path: paths.newInvoice, page: PAGES.form },
      { path: paths.invoicesTrash, page: PAGES.invoicesTrash },
      { path: `${paths.invoices}/:id`, page: PAGES.record },
      { path: `${paths.invoices}/:id/edit`, page: PAGES.form },
      { path: `${paths.invoices}/:id/print`, page: PAGES.print },
      { path: paths.creditNotes, page: PAGES.creditNotes },
      { path: paths.creditNotesTrash, page: PAGES.creditNotesTrash },
      { path: `${paths.creditNotes}/:id`, page: PAGES.creditNote },
      { path: `${paths.creditNotes}/:id/edit`, page: PAGES.creditNoteForm },
      { path: `${paths.creditNotes}/:id/print`, page: PAGES.creditNotePrint },
      ...(hasDebts ? [{ path: paths.debts, page: PAGES.debts }] : []),
    ],
    // Адреса самого модуля (`/finance`) — список рахунків.
    home: paths.invoices,
    nav,
    resources: INVOICES_RESOURCES,
    context: InvoicesModuleContext,
    value: {
      extension,
      paths,
      clients,
      sources,
      currencies,
      payments,
      agingBuckets,
      // Редактор рядків лише повертає вибраний запис ресурсу `lineItem.resource` у ці самі функції.
      lineItem: lineItem as DocumentLineItem<RaRecord> | undefined,
    },
  })
}
