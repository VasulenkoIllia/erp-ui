/**
 * Модуль B2 «Ліди й угоди» (SPEC §14, §17; ADR-0020, ADR-0116) — точка входу.
 *
 *   const dealsModule = createDealsModule({
 *     basePath: "/sales",
 *     extension: dealsExtension,
 *     clients: { resource: "organizations", labelField: "name", href: contactsModule.paths.organization },
 *     contacts: { resource: "contacts", labelField: "name", href: contactsModule.paths.contact },
 *     quotes: { href: salesModule.paths.quote },
 *   })
 *   <Routes>{dealsModule.routes.map(…)}</Routes>  // чи useRoutes(dealsModule.routes)
 *
 * Фабрика повертає маршрути React Router зі сторінками модуля (лінивими чанками, `Suspense` і межа помилок — у
 * застосунку), пункти навігації, ресурси для прав і моків і `preload` за адресою. Файли модуля в проекті не
 * правляться: зміни під клієнта — у файлі розширення (`src/extensions/B2-deals.ts`). Моки — окремо, `./mocks`
 * (`createDealsMocks`), щоб MSW не потрапив у застосунок.
 */
import { MODULE_ICONS, SHELL_ICONS } from "@/lib/icons"
import { lazyWithPreload, type PreloadableComponent } from "@/lib/lazy"
import { createModule, type ErpModule, type ModuleNavItem } from "@/lib/module"

import type { DealsExtension } from "./extension"
import {
  DealsModuleContext,
  dealsPaths,
  type DealsPaths,
} from "./module-context"
import {
  DEALS,
  DEALS_RESOURCES,
  DEFAULT_DEALS_CLIENTS,
  DEFAULT_DEALS_CONTACTS,
  DEFAULT_LOST_REASON_KIND,
  LEADS,
  type DealsClients,
  type DealsContacts,
  type DealsQuotes,
  type DealsResource,
} from "./resources"

export type {
  DealActionId,
  DealColumnId,
  DealFieldId,
  DealFilterId,
  DealFormFieldId,
  DealListExtension,
  DealsExtension,
  DealSectionId,
  DealsMessages,
  DealsMockExtension,
  DealTabId,
  LeadActionId,
  LeadColumnId,
  LeadFieldId,
  LeadFilterId,
  LeadFormFieldId,
  LeadListExtension,
  LeadSectionId,
  LeadTabId,
} from "./extension"
export type { DealsPaths } from "./module-context"
export type {
  DealsClients,
  DealsContacts,
  DealsQuotes,
  DealsResource,
} from "./resources"
// Типи для файлу розширення й компонентів слотів проекту: не з внутрішніх файлів модуля.
export type { Deal, Lead } from "./contract"
export type { ExtensionField } from "@/lib/extension-fields"

export const DEALS_MODULE_ID = "B2"

export type DealsNavItem = ModuleNavItem

export type DealsModule = ErpModule<
  typeof DEALS_MODULE_ID,
  DealsPaths,
  DealsNavItem,
  DealsResource
>

export interface DealsModuleOptions {
  /** Початок адрес модуля: `""` — `/deals`, `/leads`; `"/sales"` — `/sales/deals`. */
  readonly basePath?: string
  /** Розширення проекту (ADR-0020). */
  readonly extension?: DealsExtension
  /** Клієнти угоди: ресурс, поле назви й адреса картки; за замовчуванням — `organizations` модуля B1 без посилання. */
  readonly clients?: DealsClients
  /**
   * Контакти для конвертації ліда (ADR-0117): ресурс, поле імені й адреса картки; за замовчуванням — `contacts`
   * модуля B1 без посилання.
   */
  readonly contacts?: DealsContacts
  /** Пропозиції з угоди: адреса картки пропозиції (модуль B3); без опції кнопки «Створити пропозицію» немає. */
  readonly quotes?: DealsQuotes
  /** Вид причин програшу в довіднику A6; за замовчуванням `reject` («Відмова»). Сервер проекту тримає той самий. */
  readonly lostReasonKind?: string
}

const PAGES = {
  deals: lazyWithPreload(() =>
    import("./pages/deals-list-page").then((m) => m.DealsListPage),
  ),
  deal: lazyWithPreload(() =>
    import("./pages/deal-page").then((m) => m.DealPage),
  ),
  leads: lazyWithPreload(() =>
    import("./pages/leads-list-page").then((m) => m.LeadsListPage),
  ),
  lead: lazyWithPreload(() =>
    import("./pages/lead-page").then((m) => m.LeadPage),
  ),
  dealsTrash: lazyWithPreload(() =>
    import("./pages/deals-trash-page").then((m) => m.DealsTrashPage),
  ),
  leadsTrash: lazyWithPreload(() =>
    import("./pages/deals-trash-page").then((m) => m.LeadsTrashPage),
  ),
} satisfies Record<string, PreloadableComponent<object>>

const NO_EXTENSION: DealsExtension = {}

export function createDealsModule({
  basePath = "",
  extension = NO_EXTENSION,
  clients = DEFAULT_DEALS_CLIENTS,
  contacts = DEFAULT_DEALS_CONTACTS,
  quotes,
  lostReasonKind = DEFAULT_LOST_REASON_KIND,
}: DealsModuleOptions = {}): DealsModule {
  const paths = dealsPaths(basePath)
  return createModule({
    id: DEALS_MODULE_ID,
    basePath,
    paths,
    pages: [
      { path: paths.deals, page: PAGES.deals },
      { path: paths.dealsTrash, page: PAGES.dealsTrash },
      { path: `${paths.deals}/:id`, page: PAGES.deal },
      { path: paths.leads, page: PAGES.leads },
      { path: paths.leadsTrash, page: PAGES.leadsTrash },
      { path: `${paths.leads}/:id`, page: PAGES.lead },
    ],
    // Адреса самого модуля (`/sales`) — воронка угод.
    home: paths.deals,
    nav: [
      {
        id: "B2-deals",
        label: { uk: "Угоди", en: "Deals", ru: "Сделки", de: "Deals" },
        href: paths.deals,
        icon: MODULE_ICONS.B2,
        access: { resource: DEALS, action: "read" },
      },
      {
        id: "B2-leads",
        label: { uk: "Ліди", en: "Leads", ru: "Лиды", de: "Leads" },
        href: paths.leads,
        icon: SHELL_ICONS.leads,
        access: { resource: LEADS, action: "read" },
      },
    ],
    resources: DEALS_RESOURCES,
    context: DealsModuleContext,
    value: {
      extension,
      paths,
      clients,
      contacts,
      lostReasonKind,
      ...(quotes ? { quotes } : {}),
    },
  })
}
