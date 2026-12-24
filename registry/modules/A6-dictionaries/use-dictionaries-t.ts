import { createModuleT, type ModuleLoaders } from "@/lib/i18n-namespaces"

import type { DictionariesMessages } from "./extension"
import uk from "./i18n/uk.json"
import { useDictionariesModule } from "./module-context"

/**
 * Рядки модуля іншими мовами, кожна мова своїм чанком (ADR-0009, ADR-0110).
 * В англійській і німецькій немає форм `_few` і `_many`, тож тип рядків з української; у російській
 * форми ті самі, і пропущений ключ ловить `tsc`. Зайвий ключ і рядки en, de перевіряє тест паритету.
 */
const loaders: ModuleLoaders<DictionariesMessages> = {
  en: () =>
    import("./i18n/en.json").then(
      (m) => m.default as unknown as DictionariesMessages,
    ),
  ru: () => import("./i18n/ru.json").then((m) => m.default),
  de: () =>
    import("./i18n/de.json").then(
      (m) => m.default as unknown as DictionariesMessages,
    ),
}

/**
 * Переклад рядків модуля для сторінок (простір імен `A6-dictionaries`): перевизначення — з `strings`
 * розширення проекту.
 */
export const useDictionariesT = createModuleT<DictionariesMessages>(
  "A6-dictionaries",
  uk,
  loaders,
  useDictionariesModule,
)

export type DictionariesT = ReturnType<typeof useDictionariesT>
