import { createDealsModule } from "@/registry/modules/B2-deals"

import { contactsModule } from "@/contacts-module"
import { dealsExtension } from "@/extensions/B2-deals"
import { MODULE_ROUTES } from "@/router"
import { salesModule } from "@/sales-module"

/**
 * Модуль B2 «Ліди й угоди» в демо на місці заглушки `/m/B2` (ADR-0116): клієнти угоди — організації модуля B1 з
 * посиланням на їхню картку; маршрути й навігація — у `kit-modules.ts`, як і для інших модулів кіта. Конвертація
 * ліда створює контакт B1, пропозиція з угоди відкривається карткою пропозиції B3 (ADR-0117): лише адреси, без
 * зв'язку між модулями.
 */
export const dealsModule = createDealsModule({
  basePath: MODULE_ROUTES.dealsModule,
  extension: dealsExtension,
  clients: {
    resource: "organizations",
    labelField: "name",
    descriptionField: "code",
    href: contactsModule.paths.organization,
  },
  contacts: {
    resource: "contacts",
    labelField: "name",
    descriptionField: "email",
    href: contactsModule.paths.contact,
  },
  quotes: { href: salesModule.paths.quote },
})
