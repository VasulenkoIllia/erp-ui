/**
 * Ресурс модуля N5 без схем: його бере точка входу (`index.ts`) для панелі розробника, не тягнучи
 * zod і схеми контракту в перший екран застосунку.
 */
import type { ModuleResource } from "@/lib/module-core"

/** Ресурс сценаріїв моків (`lib/mock-notifications`). Прав немає: людина бачить лише своє. */
export const NOTIFICATIONS = "notifications"

export type NotificationsResource = ModuleResource

export const NOTIFICATIONS_RESOURCES: readonly NotificationsResource[] = [
  {
    name: NOTIFICATIONS,
    label: {
      uk: "Сповіщення",
      en: "Notifications",
      ru: "Уведомления",
      de: "Benachrichtigungen",
    },
  },
]
