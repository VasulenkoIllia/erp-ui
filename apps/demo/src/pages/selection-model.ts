import { useDemoTranslation } from "@/i18n"
import { ukSelectionPage } from "@/i18n/pages"

export const useSelectionT = () =>
  useDemoTranslation([ukSelectionPage], { keyPrefix: "selectionPage" }).t
