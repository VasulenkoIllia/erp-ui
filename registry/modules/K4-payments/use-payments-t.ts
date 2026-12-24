import type { MessageKey } from "@/lib/i18n"
import { createModuleT, type ModuleLoaders } from "@/lib/i18n-namespaces"

import type { PaymentsMessages } from "./extension"
import uk from "./i18n/uk.json"
import { usePaymentsModule } from "./module-context"

/** Ключ рядка модуля: `payment.title`, `paymentForm.invoices.auto` (без суфіксів множини). */
export type PaymentsKey = MessageKey<PaymentsMessages>

/**
 * Рядки модуля іншими мовами, кожна мова своїм чанком (ADR-0009, ADR-0110).
 * В англійській і німецькій немає форм `_few` і `_many`, тож тип рядків з української; у російській
 * форми ті самі, і пропущений ключ ловить `tsc`. Зайвий ключ і рядки en, de перевіряє тест паритету.
 */
const loaders: ModuleLoaders<PaymentsMessages> = {
  en: () =>
    import("./i18n/en.json").then(
      (m) => m.default as unknown as PaymentsMessages,
    ),
  ru: () => import("./i18n/ru.json").then((m) => m.default),
  de: () =>
    import("./i18n/de.json").then(
      (m) => m.default as unknown as PaymentsMessages,
    ),
}

/**
 * Переклад рядків модуля для сторінок (простір імен `K4-payments`): перевизначення — з `strings`
 * розширення проекту.
 */
export const usePaymentsT = createModuleT<PaymentsMessages>(
  "K4-payments",
  uk,
  loaders,
  usePaymentsModule,
)
