import { createModuleT, type ModuleLoaders } from "@/lib/i18n-namespaces"

import type { TasksMessages } from "./extension"
import uk from "./i18n/uk.json"
import { useTasksModule } from "./module-context"

/**
 * Рядки модуля іншими мовами, кожна мова своїм чанком (ADR-0009, ADR-0110). В англійській і німецькій
 * немає форм `_few` і `_many`, тож тип рядків з української; у російській форми ті самі.
 */
const loaders: ModuleLoaders<TasksMessages> = {
  en: () =>
    import("./i18n/en.json").then((m) => m.default as unknown as TasksMessages),
  ru: () => import("./i18n/ru.json").then((m) => m.default),
  de: () =>
    import("./i18n/de.json").then((m) => m.default as unknown as TasksMessages),
}

/**
 * Переклад рядків модуля для сторінок і секцій (простір імен `I1-tasks`): перевизначення — з
 * `strings` розширення проекту.
 */
export const useTasksT = createModuleT<TasksMessages>(
  "I1-tasks",
  uk,
  loaders,
  useTasksModule,
)
