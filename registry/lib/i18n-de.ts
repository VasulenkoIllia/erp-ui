/**
 * Рядки кіта erp-ui німецькою (простір імен `erp-ui`, ADR-0110): ті самі ключі, що в `i18n-uk.ts`. Вантажаться
 * цілими окремим чанком, коли людина обирає німецьку (ADR-0009). Розділи лежать групами `i18n-de-*`; `auth` і
 * `documentGenerator` діляться між базою й групами, тож їх зливаємо на рівень глибше, як в `i18n-uk.ts`.
 * Множина — лише `_one/_other`; паритет ключів і форм перевіряє тест.
 */
import type { ErpUiTranslation } from "@/registry/lib/i18n-uk"
import { deAccess } from "@/registry/lib/i18n-de-access"
import { deAccount } from "@/registry/lib/i18n-de-account"
import { deBase } from "@/registry/lib/i18n-de-base"
import { deCompany } from "@/registry/lib/i18n-de-company"
import { deDocuments } from "@/registry/lib/i18n-de-documents"
import { deLists } from "@/registry/lib/i18n-de-lists"
import { deMessages } from "@/registry/lib/i18n-de-messages"
import { dePlanning } from "@/registry/lib/i18n-de-planning"

export const de = {
  ...deBase,
  ...deAccount,
  ...deAccess,
  ...deCompany,
  ...deLists,
  ...deDocuments,
  ...dePlanning,
  ...deMessages,
  auth: { ...deBase.auth, ...deAccount.auth },
  documentGenerator: {
    ...deBase.documentGenerator,
    ...deDocuments.documentGenerator,
  },
} satisfies ErpUiTranslation
