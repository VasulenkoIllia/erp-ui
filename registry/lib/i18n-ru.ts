/**
 * Рядки кіта erp-ui російською (простір імен `erp-ui`, ADR-0110): ті самі ключі, що в `i18n-uk.ts`. Вантажаться
 * цілими окремим чанком, коли людина обирає російську (ADR-0009). Розділи лежать групами `i18n-ru-*`; `auth` і
 * `documentGenerator` діляться між базою й групами, тож їх зливаємо на рівень глибше, як в `i18n-uk.ts`.
 * Множина — `_one/_few/_many/_other`; паритет ключів і форм перевіряє тест.
 */
import type { ErpUiTranslation } from "@/registry/lib/i18n-uk"
import { ruAccess } from "@/registry/lib/i18n-ru-access"
import { ruAccount } from "@/registry/lib/i18n-ru-account"
import { ruBase } from "@/registry/lib/i18n-ru-base"
import { ruCompany } from "@/registry/lib/i18n-ru-company"
import { ruDocuments } from "@/registry/lib/i18n-ru-documents"
import { ruLists } from "@/registry/lib/i18n-ru-lists"
import { ruMessages } from "@/registry/lib/i18n-ru-messages"
import { ruPlanning } from "@/registry/lib/i18n-ru-planning"

export const ru = {
  ...ruBase,
  ...ruAccount,
  ...ruAccess,
  ...ruCompany,
  ...ruLists,
  ...ruDocuments,
  ...ruPlanning,
  ...ruMessages,
  auth: { ...ruBase.auth, ...ruAccount.auth },
  documentGenerator: {
    ...ruBase.documentGenerator,
    ...ruDocuments.documentGenerator,
  },
} satisfies ErpUiTranslation
