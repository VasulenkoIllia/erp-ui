import type { MessageKey } from "@/lib/i18n"
import {
  createModuleSheetT,
  createModuleT,
  type ModuleLoaders,
  type ModuleSheetT,
} from "@/lib/i18n-namespaces"

import type { InvoicesMessages } from "./extension"
import uk from "./i18n/uk.json"
import { useInvoicesModule } from "./module-context"

/** Ключ рядка модуля: `invoice.title`, `invoices.bulk.cancel` (без суфіксів множини). */
export type InvoicesKey = MessageKey<InvoicesMessages>

/**
 * Рядки модуля іншими мовами, кожна мова своїм чанком (ADR-0009, ADR-0110).
 * В англійській і німецькій немає форм `_few` і `_many`, тож тип рядків з української; у російській
 * форми ті самі, і пропущений ключ ловить `tsc`. Зайвий ключ і рядки en, de перевіряє тест паритету.
 */
const loaders: ModuleLoaders<InvoicesMessages> = {
  en: () =>
    import("./i18n/en.json").then(
      (m) => m.default as unknown as InvoicesMessages,
    ),
  ru: () => import("./i18n/ru.json").then((m) => m.default),
  de: () =>
    import("./i18n/de.json").then(
      (m) => m.default as unknown as InvoicesMessages,
    ),
}

/**
 * Переклад рядків модуля для сторінок (простір імен `K2-invoices`): перевизначення — з `strings`
 * розширення проекту.
 */
export const useInvoicesT = createModuleT<InvoicesMessages>(
  "K2-invoices",
  uk,
  loaders,
  useInvoicesModule,
)

/** Переклад рядків модуля мовою аркуша друку (`<документ>.sheet.*`, ADR-0086). */
export type InvoicesSheetT = ModuleSheetT<InvoicesMessages>["t"]

/** Рядки модуля мовою документа: назва й тексти аркуша друку з перевизначеннями `strings`. */
export const useInvoicesSheetT = createModuleSheetT<InvoicesMessages>(
  "K2-invoices",
  uk,
  loaders,
  useInvoicesModule,
)
