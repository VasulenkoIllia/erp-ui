/**
 * Ресурси модуля K4 без схем: їх бере точка входу (`index.ts`) для прав, журналу аудиту, токенів API
 * й панелі розробника, не тягнучи zod і схеми контракту в перший екран застосунку.
 */
import type { ModuleResourceWithActions } from "@/lib/module-core"

/**
 * Оплати клієнтів за рахунками (ADR-0073). `sales-payments`, бо оплати постачальникам (K3) — інший
 * ресурс.
 */
export const PAYMENTS = "sales-payments"

/**
 * Повернення грошей клієнтам (ADR-0083): окремий документ зі своєю серією номерів і своїм правом, на
 * рахунки з переплатою.
 */
export const REFUNDS = "sales-refunds"

/**
 * Дії права `<ресурс>:<дія>`: читання, реєстрація оплати чи повернення й дії графа (ADR-0057). Документ
 * не змінюють і не видаляють: він одразу проведений.
 */
export type PaymentsResource = ModuleResourceWithActions

export const PAYMENTS_RESOURCES: readonly PaymentsResource[] = [
  {
    name: PAYMENTS,
    label: { uk: "Оплати", en: "Payments", ru: "Оплаты", de: "Zahlungen" },
    actions: ["read", "create", "cancel", "reverse"],
  },
  {
    name: REFUNDS,
    label: {
      uk: "Повернення клієнтам",
      en: "Customer refunds",
      ru: "Возвраты клиентам",
      de: "Rückerstattungen an Kunden",
    },
    actions: ["read", "create", "cancel", "reverse"],
  },
]
