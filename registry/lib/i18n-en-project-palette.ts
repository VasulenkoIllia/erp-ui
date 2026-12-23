/** Палітра проекту (ADR-0121) англійською — ті самі ключі, що в `i18n-uk-project-palette.ts`. */
import type { ErpUiTranslation } from "@/registry/lib/i18n-uk"
import type { ukProjectPalette } from "@/registry/lib/i18n-uk-project-palette"

export const enProjectPalette = {
  projectPalette: {
    label: "Project palette",
    hint: "Everyone who has not picked their own sees it.",
    preview: "Only you see this so far.",
    save: "Save for everyone",
    saved: "Project palette saved",
    failed: "Couldn't save: {{message}}",
    own: "You have your own palette: {{palette}}. You will see the project palette once you drop it.",
    resetOwn: "Show me the project palette",
  },
} satisfies ErpUiTranslation<typeof ukProjectPalette>
