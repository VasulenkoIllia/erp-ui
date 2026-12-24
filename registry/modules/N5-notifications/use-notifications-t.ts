import { createModuleT, type ModuleLoaders } from "@/lib/i18n-namespaces"

import type { NotificationsMessages } from "./extension"
import uk from "./i18n/uk.json"
import { useNotificationsModule } from "./module-context"

/**
 * Рядки модуля іншими мовами, кожна мова своїм чанком (ADR-0009, ADR-0110).
 * Пропущений ключ будь-якої мови ловить `tsc`, зайвий — тест паритету.
 */
const loaders: ModuleLoaders<NotificationsMessages> = {
  en: () => import("./i18n/en.json").then((m) => m.default),
  ru: () => import("./i18n/ru.json").then((m) => m.default),
  de: () => import("./i18n/de.json").then((m) => m.default),
}

/**
 * Переклад рядків модуля для сторінок (простір імен `N5-notifications`): перевизначення — з `strings`
 * розширення проекту.
 */
export const useNotificationsT = createModuleT<NotificationsMessages>(
  "N5-notifications",
  uk,
  loaders,
  useNotificationsModule,
)
