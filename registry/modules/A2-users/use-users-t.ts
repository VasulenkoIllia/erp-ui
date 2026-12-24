import { createModuleT, type ModuleLoaders } from "@/lib/i18n-namespaces"

import type { UsersMessages } from "./extension"
import uk from "./i18n/uk.json"
import { useUsersModule } from "./module-context"

/**
 * Рядки модуля іншими мовами, кожна мова своїм чанком (ADR-0009, ADR-0110).
 * В англійській і німецькій немає форм `_few` і `_many`, тож тип рядків з української; у російській
 * форми ті самі, і пропущений ключ ловить `tsc`. Зайвий ключ і рядки en, de перевіряє тест паритету.
 */
const loaders: ModuleLoaders<UsersMessages> = {
  en: () =>
    import("./i18n/en.json").then((m) => m.default as unknown as UsersMessages),
  ru: () => import("./i18n/ru.json").then((m) => m.default),
  de: () =>
    import("./i18n/de.json").then((m) => m.default as unknown as UsersMessages),
}

/**
 * Переклад рядків модуля для сторінок (простір імен `A2-users`): перевизначення — з `strings`
 * розширення проекту.
 */
export const useUsersT = createModuleT<UsersMessages>(
  "A2-users",
  uk,
  loaders,
  useUsersModule,
)
