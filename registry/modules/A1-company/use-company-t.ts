import { createModuleT, type ModuleLoaders } from "@/lib/i18n-namespaces"

import type { CompanyMessages } from "./extension"
import uk from "./i18n/uk.json"
import { useCompanyModule } from "./module-context"

/**
 * Рядки модуля іншими мовами, кожна мова своїм чанком (ADR-0009, ADR-0110).
 * В англійській і німецькій немає форм `_few` і `_many`, тож тип рядків з української; у російській
 * форми ті самі, і пропущений ключ ловить `tsc`. Зайвий ключ і рядки en, de перевіряє тест паритету.
 */
const loaders: ModuleLoaders<CompanyMessages> = {
  en: () =>
    import("./i18n/en.json").then(
      (m) => m.default as unknown as CompanyMessages,
    ),
  ru: () => import("./i18n/ru.json").then((m) => m.default),
  de: () =>
    import("./i18n/de.json").then(
      (m) => m.default as unknown as CompanyMessages,
    ),
}

/**
 * Переклад рядків модуля для сторінок (простір імен `A1-company`): перевизначення — з `strings`
 * розширення проекту.
 */
export const useCompanyT = createModuleT<CompanyMessages>(
  "A1-company",
  uk,
  loaders,
  useCompanyModule,
)
