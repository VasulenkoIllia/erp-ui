import type { DealsExtension } from "@/registry/modules/B2-deals"

import { timelineModule } from "@/timeline-module"

/**
 * Розширення модуля B2 «Ліди й угоди» під клієнта (ADR-0020) — так виглядає файл проекту `src/extensions/B2-deals.ts`:
 * стрічка запису модуля N1 на картках угоди й ліда замість «Історії» (ADR-0054). Решта — як у модулі.
 */
export const dealsExtension: DealsExtension = {
  deals: { aside: timelineModule.aside },
  leads: { aside: timelineModule.aside },
}
