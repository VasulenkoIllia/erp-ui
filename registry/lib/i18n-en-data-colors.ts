/** Назви кольорів даних (ADR-0118) англійською — ті самі ключі, що в `i18n-uk-data-colors.ts`. */
import type { ErpUiTranslation } from "@/registry/lib/i18n-uk"
import type { ukDataColors } from "@/registry/lib/i18n-uk-data-colors"

export const enDataColors = {
  dataColors: {
    gray: "Grey",
    brown: "Brown",
    orange: "Orange",
    yellow: "Yellow",
    green: "Green",
    teal: "Teal",
    blue: "Blue",
    purple: "Purple",
    pink: "Pink",
    red: "Red",
  },
} satisfies ErpUiTranslation<typeof ukDataColors>
