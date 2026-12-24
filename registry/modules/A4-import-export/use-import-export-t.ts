import { createModuleT, type ModuleLoaders } from "@/lib/i18n-namespaces"

import type { ImportExportMessages } from "./extension"
import uk from "./i18n/uk.json"
import { useImportExportModule } from "./module-context"

/**
 * Рядки модуля іншими мовами, кожна мова своїм чанком (ADR-0009, ADR-0110).
 * В англійській і німецькій немає форм `_few` і `_many`, тож тип рядків з української; у російській
 * форми ті самі, і пропущений ключ ловить `tsc`. Зайвий ключ і рядки en, de перевіряє тест паритету.
 */
const loaders: ModuleLoaders<ImportExportMessages> = {
  en: () =>
    import("./i18n/en.json").then(
      (m) => m.default as unknown as ImportExportMessages,
    ),
  ru: () => import("./i18n/ru.json").then((m) => m.default),
  de: () =>
    import("./i18n/de.json").then(
      (m) => m.default as unknown as ImportExportMessages,
    ),
}

/**
 * Переклад рядків модуля для сторінок (простір імен `A4-import-export`): перевизначення — з `strings`
 * розширення проекту.
 */
export const useImportExportT = createModuleT<ImportExportMessages>(
  "A4-import-export",
  uk,
  loaders,
  useImportExportModule,
)

export type ImportExportT = ReturnType<typeof useImportExportT>
