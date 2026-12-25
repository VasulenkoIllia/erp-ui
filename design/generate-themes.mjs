#!/usr/bin/env node
/**
 * Генератор design/themes.css і кольорів листа registry/lib/email-colors.ts (ADR-0128) з
 * design/palette-tokens.json (джерело правди для кольорів).
 *   node design/generate-themes.mjs          — перезаписати обидва файли
 *   node design/generate-themes.mjs --check  — перевірити, що вони актуальні (для CI)
 * Руками ці файли не правимо.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const designDir = path.dirname(fileURLToPath(import.meta.url))
const TOKENS = path.join(designDir, "palette-tokens.json")
const OUTPUT = path.join(designDir, "themes.css")
const EMAIL_OUTPUT = path.join(designDir, "../registry/lib/email-colors.ts")

/** Порядок палітр у файлі; перша — типова (`:root` без атрибута). */
const ORDER = ["sapphire", "indigo", "graphite", "teal", "terracotta"]

const HEADER = `/*
 * ERP UI kit — theme palettes (generated from palette-tokens.json by design/generate-themes.mjs; do not hand-edit).
 * 5 palettes × light/dark. Main palettes: sapphire, graphite.
 * Usage on <html>: data-palette="sapphire|indigo|graphite|teal|terracotta",
 *   class="dark" for dark mode, data-sidebar="dark" for a dark sidebar in light mode,
 *   data-density="compact" for compact density.
 * Print: dark mode applies to the screen only, paper is always light; data-theme="light" on an element
 *   keeps it light in dark mode (a sheet in the print preview).
 * Contrast: all key pairs checked to WCAG 2.2 AA (text 4.5:1, input border/focus 3:1) in both modes.
 * Chart colors: validated for colour-vision deficiency (adjacent pairs) on card surfaces.
 * Status colors (success/warning/destructive/info) are identical in every palette.
 * Data colors (--data-<name>, -soft, -foreground; ADR-0118) are identical in every palette: a dot ≥ 3:1 and
 * text ≥ 4.5:1 on its soft fill and on the page, card, muted and accent surfaces (dot also on popover and sidebar),
 * both modes (check-contrast.mjs, dataColorPairs).
 * Palette swatches (--palette-<id>; ADR-0121): the primary colour of every palette, whatever palette is on — a dot in
 * the palette picker, ≥ 3:1 on the page, card, popover and accent surfaces (check-contrast.mjs, swatchPairs).
 */

:root {
  --radius: 0.5rem;
  --control-h: 2.25rem;
  --row-h: 2.75rem;
  --touch-min: 2.75rem;
}
:root[data-density="compact"] {
  --control-h: 2rem;
  --row-h: 2rem;
  --touch-min: 1.5rem;
}
/* Modal scrim — the same in every palette. */
:root {
  --overlay: oklch(0 0 0 / 0.1);
}
:root.dark {
  --overlay: oklch(0 0 0 / 0.3);
}
/* Scannable codes (QR, barcodes) — always dark on light in every palette and mode:
 * inverted codes do not scan in every app. Contrast ≈ 19:1. */
:root {
  --scan: oklch(1 0 0);
  --scan-foreground: oklch(0.15 0 0);
}
`

/** Кольори даних (ADR-0118): суфікс CSS-змінної ← роль у `dataColors`. */
const DATA_ROLES = [
  ["", "solid"],
  ["-soft", "soft"],
  ["-foreground", "foreground"],
]

const dataVars = (data) =>
  data.order.flatMap((name) =>
    DATA_ROLES.map(([suffix]) => `--data-${name}${suffix}`),
  )

const footer = (data) => `
/* Tailwind v4: expose the extra tokens as utilities (bg-success, text-warning-foreground, bg-data-blue, bg-palette-teal, …).
 * The standard shadcn tokens are mapped in registry/tokens/base.css. */
@theme inline {
  --color-success: var(--success);
  --color-success-foreground: var(--success-foreground);
  --color-success-soft: var(--success-soft);
  --color-warning: var(--warning);
  --color-warning-foreground: var(--warning-foreground);
  --color-warning-soft: var(--warning-soft);
  --color-info: var(--info);
  --color-info-foreground: var(--info-foreground);
  --color-info-soft: var(--info-soft);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-destructive-soft: var(--destructive-soft);
  --color-overlay: var(--overlay);
  --color-scan: var(--scan);
  --color-scan-foreground: var(--scan-foreground);
  /* Hover основної кнопки: зсув до --foreground, тобто завжди «від» тексту кнопки —
   * контраст з primary-foreground лише зростає (перевіряє check-contrast, пара primaryHover). */
  --color-primary-hover: color-mix(in oklab, var(--primary) 85%, var(--foreground));
${[...ORDER.map((id) => `--palette-${id}`), ...dataVars(data)]
  .map((v) => `  --color-${v.slice(2)}: var(${v});`)
  .join("\n")}
}
`

/** CSS-змінна ← ключ токена (для основного блоку теми). */
const MAIN_VARS = [
  ["background", "background"],
  ["foreground", "foreground"],
  ["card", "card"],
  ["card-foreground", "foreground"],
  ["popover", "popover"],
  ["popover-foreground", "foreground"],
  ["primary", "primary"],
  ["primary-foreground", "primaryForeground"],
  ["secondary", "secondary"],
  ["secondary-foreground", "secondaryForeground"],
  ["muted", "muted"],
  ["muted-foreground", "mutedForeground"],
  ["accent", "accent"],
  ["accent-foreground", "accentForeground"],
  ["destructive", "destructive"],
  ["destructive-foreground", "destructiveForeground"],
  ["destructive-soft", "destructiveSoft"],
  ["success", "success"],
  ["success-foreground", "successForeground"],
  ["success-soft", "successSoft"],
  ["warning", "warning"],
  ["warning-foreground", "warningForeground"],
  ["warning-soft", "warningSoft"],
  ["info", "info"],
  ["info-foreground", "infoForeground"],
  ["info-soft", "infoSoft"],
  ["border", "border"],
  ["input", "input"],
  ["ring", "ring"],
]

const SIDEBAR_VARS = [
  ["sidebar", "sidebar"],
  ["sidebar-foreground", "sidebarForeground"],
  ["sidebar-primary", "sidebarPrimary"],
  ["sidebar-primary-foreground", "sidebarPrimaryForeground"],
  ["sidebar-accent", "sidebarAccent"],
  ["sidebar-accent-foreground", "sidebarForeground"],
  ["sidebar-border", "sidebarBorder"],
  ["sidebar-ring", "ring"],
]

const SIDEBAR_DARK_VARS = [
  ["sidebar", "sidebarDark"],
  ["sidebar-foreground", "sidebarDarkForeground"],
  ["sidebar-primary", "sidebarDarkPrimary"],
  ["sidebar-primary-foreground", "sidebarDarkPrimaryForeground"],
  ["sidebar-accent", "sidebarDarkAccent"],
  ["sidebar-accent-foreground", "sidebarDarkForeground"],
  ["sidebar-border", "sidebarDarkBorder"],
  ["sidebar-ring", "sidebarDarkPrimary"],
]

function value(mode, key, palette) {
  const token = mode[key]
  if (!token?.css) throw new Error(`${palette}: немає токена ${key}`)
  return token.css
}

function block(selectors, lines) {
  return `${selectors.join(",\n")} {\n${lines.map((l) => `  ${l}`).join("\n")}\n}\n`
}

/** Блок усередині @media: на два пробіли глибше. */
const indent = (css) =>
  css
    .split("\n")
    .map((l) => (l ? `  ${l}` : l))
    .join("\n")

function themeBlock(name, palette, mode, isDefault, isDark) {
  const lines = MAIN_VARS.map(([v, k]) => `--${v}: ${value(mode, k, name)};`)
  mode.charts.forEach((c, i) => lines.push(`--chart-${i + 1}: ${c};`))
  for (const [v, k] of SIDEBAR_VARS)
    lines.push(`--${v}: ${value(mode, k, name)};`)
  const base = isDark ? ":root.dark" : ":root"
  const selectors = [`${base}[data-palette="${name}"]`]
  if (isDefault) selectors.unshift(base)
  // Аркуш перегляду друку світлий і в темній темі (PF08, ADR-0062).
  if (!isDark) {
    selectors.push(`:root[data-palette="${name}"] [data-theme="light"]`)
    if (isDefault) selectors.push(`[data-theme="light"]`)
  }
  const title = isDark
    ? `${palette.name} — dark`
    : `${palette.name} (${palette.hueName}) — light`
  // Папір завжди світлий: темна тема лише для екрана (PF08, ADR-0062).
  return isDark
    ? `/* ${title} */\n@media not print {\n${indent(block(selectors, lines))}}\n`
    : `/* ${title} */\n${block(selectors, lines)}`
}

function dataColorLines(data, mode) {
  return data.order.flatMap((name) =>
    DATA_ROLES.map(([suffix, role]) => {
      const token = data[mode]?.[name]?.[role]
      if (!token?.css)
        throw new Error(`dataColors: немає токена ${mode}.${name}.${role}`)
      return `--data-${name}${suffix}: ${token.css};`
    }),
  )
}

/** Назви кольорів даних стають іменами CSS-змінних і утиліт: латиниця, без повторів, ті самі в обох темах. */
function checkDataColors(data) {
  if (!data) throw new Error("Немає кольорів даних (dataColors)")
  const { order } = data
  if (!Array.isArray(order) || order.length === 0)
    throw new Error("dataColors.order: потрібен непорожній масив назв")
  const bad = order.filter((name) => !/^[a-z]+$/.test(name))
  if (bad.length)
    throw new Error(
      `dataColors.order: назва не з малих латинських літер — ${bad.join(", ")}`,
    )
  if (new Set(order).size !== order.length)
    throw new Error("dataColors.order: назви повторюються")
  for (const mode of ["light", "dark"]) {
    const keys = Object.keys(data[mode] ?? {})
      .sort()
      .join(",")
    if (keys !== [...order].sort().join(","))
      throw new Error(`dataColors.${mode}: кольори не збігаються з order`)
  }
}

/** Кольори даних однакові в усіх палітрах; темні — лише для екрана, аркуш друку світлий (ADR-0062). */
function dataColorsBlock(data) {
  return (
    "\n/* Data colors — light */\n" +
    block([":root", `[data-theme="light"]`], dataColorLines(data, "light")) +
    "/* Data colors — dark */\n" +
    `@media not print {\n${indent(block([":root.dark"], dataColorLines(data, "dark")))}}\n`
  )
}

/** Зразки палітр (ADR-0121): основний колір кожної видно в будь-якій палітрі; темні — лише для екрана. */
function swatchesBlock(palettes) {
  const lines = (mode) =>
    ORDER.map(
      (id) => `--palette-${id}: ${value(palettes[id][mode], "primary", id)};`,
    )
  return (
    "\n/* Palette swatches — light */\n" +
    block([":root", `[data-theme="light"]`], lines("light")) +
    "/* Palette swatches — dark */\n" +
    `@media not print {\n${indent(block([":root.dark"], lines("dark")))}}\n`
  )
}

function sidebarDarkBlock(name, palette, isDefault) {
  const light = palette.light
  const lines = SIDEBAR_DARK_VARS.map(
    ([v, k]) => `--${v}: ${value(light, k, name)};`,
  )
  const selectors = [
    `:root[data-sidebar="dark"][data-palette="${name}"]:not(.dark)`,
  ]
  if (isDefault) selectors.unshift(`:root[data-sidebar="dark"]:not(.dark)`)
  return `/* ${palette.name} — dark sidebar in light mode */\n${block(selectors, lines)}`
}

export function generateThemes({ dataColors, ...palettes }) {
  const missing = Object.keys(palettes).filter((k) => !ORDER.includes(k))
  if (missing.length)
    throw new Error(`Палітри без місця в ORDER: ${missing.join(", ")}`)
  checkDataColors(dataColors)
  const parts = [HEADER]
  ORDER.forEach((name, i) => {
    const palette = palettes[name]
    const isDefault = i === 0
    parts.push(
      "\n" + themeBlock(name, palette, palette.light, isDefault, false),
      themeBlock(name, palette, palette.dark, isDefault, true),
      sidebarDarkBlock(name, palette, isDefault),
    )
  })
  parts.push(
    swatchesBlock(palettes),
    dataColorsBlock(dataColors),
    footer(dataColors),
  )
  return parts.join("")
}

/** Кольори листа: світлі токени палітри, якими пишемо текст, рамку й кнопку. */
const EMAIL_COLOR_KEYS = [
  "background",
  "card",
  "foreground",
  "mutedForeground",
  "border",
  "primary",
  "primaryForeground",
]

const EMAIL_HEADER = `/**
 * Кольори листа за палітрою компанії (ADR-0128). Згенеровано з design/palette-tokens.json (\`pnpm themes\`), руками
 * не правимо. Пошта не знає ні змінних CSS, ні OKLCH, тож тут hex світлої теми: пари тексту й тла ті самі, що
 * перевіряє звіт контрасту.
 */
import type { Palette } from "@/registry/lib/appearance-core"
`

/** `lib/email-colors.ts`: hex світлих токенів кожної палітри. */
export function generateEmailColors(tokens) {
  const mark = "// erp-ui: allow-raw-value — лист, згенеровано з токенів"
  const palettes = ORDER.map((id) => {
    const colors = EMAIL_COLOR_KEYS.map((key) => {
      const hex = tokens[id]?.light?.[key]?.hex
      if (!hex) throw new Error(`${id}: немає hex токена ${key}`)
      return `    ${key}: "${hex}", ${mark}`
    })
    return `  ${id}: {\n${colors.join("\n")}\n  },`
  })
  const fields = EMAIL_COLOR_KEYS.map((key) => `  readonly ${key}: string`)
  return `${EMAIL_HEADER}
export interface EmailColors {
${fields.join("\n")}
}

export const EMAIL_COLORS: Readonly<Record<Palette, EmailColors>> = {
${palettes.join("\n")}
}
`
}

function main() {
  const tokens = JSON.parse(readFileSync(TOKENS, "utf8"))
  const outputs = [
    [OUTPUT, generateThemes(tokens)],
    [EMAIL_OUTPUT, generateEmailColors(tokens)],
  ]
  if (process.argv.includes("--check")) {
    for (const [file, text] of outputs) {
      const name = path.relative(path.join(designDir, ".."), file)
      if (!existsSync(file) || readFileSync(file, "utf8") !== text) {
        console.error(
          `${name} застарів або правлений вручну. Запустіть \`pnpm themes\` і закомітьте результат.`,
        )
        process.exit(1)
      }
      console.log(`${name}: актуальний`)
    }
    return
  }
  for (const [file, text] of outputs) {
    writeFileSync(file, text)
    console.log(`Записано ${path.relative(process.cwd(), file)}`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
