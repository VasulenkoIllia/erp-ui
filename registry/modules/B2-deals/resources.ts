/**
 * Ресурси модуля B2 без схем: їх бере точка входу (`index.ts`) для прав, журналу аудиту, токенів API
 * й панелі розробника, не тягнучи zod і схеми контракту в перший екран застосунку.
 */
import type { ModuleResourceWithActions } from "@/lib/module-core"

export const DEALS = "deals"
export const LEADS = "leads"

export type DealsResource = ModuleResourceWithActions

const CRUD = ["read", "create", "update", "delete"] as const

export const DEALS_RESOURCES: readonly DealsResource[] = [
  {
    name: DEALS,
    label: { uk: "Угоди", en: "Deals", ru: "Сделки", de: "Deals" },
    actions: CRUD,
  },
  {
    name: LEADS,
    label: { uk: "Ліди", en: "Leads", ru: "Лиды", de: "Leads" },
    actions: CRUD,
  },
]

/** Ресурс клієнтів угоди: `organizations` модуля B1 чи свій ресурс проекту (опція фабрики `clients`). */
export interface DealsClients {
  /** Ресурс API клієнтів. */
  readonly resource: string
  /** Поле назви клієнта в записі ресурсу. */
  readonly labelField: string
  /** Другий рядок варіанта вибору: код ЄДРПОУ, місто. */
  readonly descriptionField?: string
  /** Адреса картки клієнта; без неї назва клієнта в угоді — текст, а не посилання. */
  readonly href?: (id: string) => string
}

/** Клієнти за замовчуванням — організації модуля B1. */
export const DEFAULT_DEALS_CLIENTS: DealsClients = {
  resource: "organizations",
  labelField: "name",
  descriptionField: "code",
}
