/**
 * Кольори листа за палітрою компанії (ADR-0128). Згенеровано з design/palette-tokens.json (`pnpm themes`), руками
 * не правимо. Пошта не знає ні змінних CSS, ні OKLCH, тож тут hex світлої теми: пари тексту й тла ті самі, що
 * перевіряє звіт контрасту.
 */
import type { Palette } from "@/registry/lib/appearance-core"

export interface EmailColors {
  readonly background: string
  readonly card: string
  readonly foreground: string
  readonly mutedForeground: string
  readonly border: string
  readonly primary: string
  readonly primaryForeground: string
}

export const EMAIL_COLORS: Readonly<Record<Palette, EmailColors>> = {
  sapphire: {
    background: "#f4f7fb", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    card: "#ffffff", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    foreground: "#0a1422", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    mutedForeground: "#55647a", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    border: "#dbe3ed", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    primary: "#2261dd", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    primaryForeground: "#fafcff", // erp-ui: allow-raw-value — лист, згенеровано з токенів
  },
  indigo: {
    background: "#f6f6f9", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    card: "#ffffff", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    foreground: "#13131c", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    mutedForeground: "#626270", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    border: "#e1e1e8", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    primary: "#4f49df", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    primaryForeground: "#fbfbff", // erp-ui: allow-raw-value — лист, згенеровано з токенів
  },
  graphite: {
    background: "#f6f7f7", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    card: "#ffffff", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    foreground: "#131416", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    mutedForeground: "#626367", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    border: "#e1e2e4", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    primary: "#191a1d", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    primaryForeground: "#fafafa", // erp-ui: allow-raw-value — лист, згенеровано з токенів
  },
  teal: {
    background: "#f4f7f8", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    card: "#ffffff", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    foreground: "#0a1618", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    mutedForeground: "#556769", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    border: "#dbe4e5", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    primary: "#007370", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    primaryForeground: "#f8fdfd", // erp-ui: allow-raw-value — лист, згенеровано з токенів
  },
  terracotta: {
    background: "#f9f6f4", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    card: "#ffffff", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    foreground: "#1a120c", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    mutedForeground: "#6d6057", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    border: "#e7e1dc", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    primary: "#bf4306", // erp-ui: allow-raw-value — лист, згенеровано з токенів
    primaryForeground: "#fffbf9", // erp-ui: allow-raw-value — лист, згенеровано з токенів
  },
}
