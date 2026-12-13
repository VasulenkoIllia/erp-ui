import { createModuleT, type ModuleLoaders } from "@/lib/i18n-namespaces"

import type { DealsMessages } from "./extension"
import uk from "./i18n/uk.json"
import { useDealsModule } from "./module-context"

/**
 * Рядки модуля іншими мовами, кожна мова своїм чанком (ADR-0009, ADR-0110). В англійській і німецькій немає форм
 * `_few` і `_many`, тож тип рядків з української; у російській форми ті самі.
 */
const loaders: ModuleLoaders<DealsMessages> = {
  en: () =>
    import("./i18n/en.json").then((m) => m.default as unknown as DealsMessages),
  ru: () => import("./i18n/ru.json").then((m) => m.default),
  de: () =>
    import("./i18n/de.json").then((m) => m.default as unknown as DealsMessages),
}

/**
 * Переклад рядків модуля для сторінок і секцій (простір імен `B2-deals`): перевизначення — з `strings` розширення
 * проекту.
 */
export const useDealsT = createModuleT<DealsMessages>(
  "B2-deals",
  uk,
  loaders,
  useDealsModule,
)
