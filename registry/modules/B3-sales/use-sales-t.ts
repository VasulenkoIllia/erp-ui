import type { MessageKey } from "@/lib/i18n"
import {
  createModuleSheetT,
  createModuleT,
  type ModuleLoaders,
  type ModuleSheetT,
} from "@/lib/i18n-namespaces"

import type { SalesMessages } from "./extension"
import uk from "./i18n/uk.json"
import { useSalesModule } from "./module-context"

/** Ключ рядка модуля: `quote.title`, `orders.bulk.cancel` (без суфіксів множини). */
export type SalesKey = MessageKey<SalesMessages>

/**
 * Рядки модуля іншими мовами, кожна мова своїм чанком (ADR-0009, ADR-0110).
 * В англійській і німецькій немає форм `_few` і `_many`, тож тип рядків з української; у російській
 * форми ті самі, і пропущений ключ ловить `tsc`. Зайвий ключ і рядки en, de перевіряє тест паритету.
 */
const loaders: ModuleLoaders<SalesMessages> = {
  en: () =>
    import("./i18n/en.json").then((m) => m.default as unknown as SalesMessages),
  ru: () => import("./i18n/ru.json").then((m) => m.default),
  de: () =>
    import("./i18n/de.json").then((m) => m.default as unknown as SalesMessages),
}

/**
 * Переклад рядків модуля для сторінок (простір імен `B3-sales`): перевизначення — з `strings`
 * розширення проекту.
 */
export const useSalesT = createModuleT<SalesMessages>(
  "B3-sales",
  uk,
  loaders,
  useSalesModule,
)

/** Переклад рядків модуля мовою аркуша друку (`<запис>.sheet.*`, ADR-0086). */
export type SalesSheetT = ModuleSheetT<SalesMessages>["t"]

/** Рядки модуля мовою документа: назва й тексти аркуша друку з перевизначеннями `strings`. */
export const useSalesSheetT = createModuleSheetT<SalesMessages>(
  "B3-sales",
  uk,
  loaders,
  useSalesModule,
)
