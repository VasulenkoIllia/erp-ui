import { createModuleContext, type ModuleContextValue } from "@/lib/module"

import type { DealsClients, DealsContacts, DealsQuotes } from "./resources"
import type { DealsExtension } from "./extension"

/** Адреси сторінок модуля від `basePath` фабрики. */
export interface DealsPaths {
  readonly deals: string
  /** Кошик угод (PF16, ADR-0095). */
  readonly dealsTrash: string
  readonly deal: (id: string) => string
  readonly leads: string
  readonly leadsTrash: string
  readonly lead: (id: string) => string
}

export function dealsPaths(basePath: string): DealsPaths {
  const base = basePath.replace(/\/+$/, "")
  const deals = `${base}/deals`
  const leads = `${base}/leads`
  return {
    deals,
    dealsTrash: `${deals}/trash`,
    deal: (id) => `${deals}/${encodeURIComponent(id)}`,
    leads,
    leadsTrash: `${leads}/trash`,
    lead: (id) => `${leads}/${encodeURIComponent(id)}`,
  }
}

export interface DealsModuleContextValue extends ModuleContextValue<
  DealsExtension,
  DealsPaths
> {
  /** Ресурс клієнтів угоди й адреса їхньої картки (опція фабрики `clients`). */
  readonly clients: DealsClients
  /** Ресурс контактів для конвертації ліда й адреса картки контакту (опція `contacts`, ADR-0117). */
  readonly contacts: DealsContacts
  /** Адреса картки пропозиції (опція `quotes`); без неї кнопки «Створити пропозицію» немає. */
  readonly quotes?: DealsQuotes
  /** Вид причин програшу в довіднику A6 (опція `lostReasonKind`, за замовчуванням `reject`). */
  readonly lostReasonKind: string
}

/** Розширення, адреси й клієнти для сторінок модуля: їх дає фабрика в маршрутах. */
export const [DealsModuleContext, useDealsModule] =
  createModuleContext<DealsModuleContextValue>("B2-deals", "createDealsModule")
