/**
 * Вподобання вигляду (SPEC §6.2, §11): палітра, тема, щільність, сайдбар і мова інтерфейсу.
 *
 * - Вигляд застосовується атрибутами на <html>; мову застосовує i18next (`syncLanguage`).
 * - Сховище — модуль із підпискою (`useAppearance` у hooks/use-appearance). localStorage — лише кеш:
 *   на сервері вподобання зберігає контракт PF11 (lib/preferences).
 * - Зберігаємо лише те, що користувач обрав сам; решту беремо з типових значень — компанії
 *   (`initAppearance`) і бренду (`setBrandAppearance`, white-label, ADR-0011).
 * - Палітру проекту обирає адміністратор (`setProjectPalette`, ADR-0121): сильніша за бренд, слабша за обране
 *   людиною.
 * - Браузер пам'ятає останню палітру проекту й останню палітру компанії чи бренду (ADR-0123), тож наступне
 *   відкриття малює її одразу.
 * - Щоб тема не блимала до завантаження JS, index.html проекту містить inline-скрипт
 *   із тією самою логікою (зразок — docs/using-erp-ui.md).
 */
import type { i18n } from "i18next"

import {
  DENSITIES,
  PALETTES,
  SIDEBARS,
  THEME_MODES,
  toPalette,
  type Density,
  type Palette,
  type Sidebar,
  type ThemeMode,
} from "@/registry/lib/appearance-core"
import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  projectLanguagesOf,
  projectLanguage,
  type Language,
} from "@/registry/lib/i18n"

// Значення вигляду без DOM — у `lib/appearance-core` (ADR-0093); проект бере їх і звідси, як раніше.
export {
  DENSITIES,
  PALETTES,
  SIDEBARS,
  THEME_MODES,
  toPalette,
  type Density,
  type Palette,
  type Sidebar,
  type ThemeMode,
}

export interface Appearance {
  palette: Palette
  theme: ThemeMode
  density: Density
  sidebar: Sidebar
  language: Language
}

export const DEFAULT_APPEARANCE: Appearance = {
  palette: "sapphire",
  theme: "system",
  density: "comfortable",
  sidebar: "light",
  language: DEFAULT_LANGUAGE,
}

export const APPEARANCE_STORAGE_KEY = "erp-ui:appearance"
/** Остання палітра проекту з сервера (`setProjectPalette`): назва палітри рядком, не вибір людини. */
export const PROJECT_PALETTE_STORAGE_KEY = "erp-ui:project-palette"
/** Остання палітра компанії чи бренду (`setBrandAppearance`, ADR-0123): назва палітри рядком, не вибір людини. */
export const BRAND_PALETTE_STORAGE_KEY = "erp-ui:brand-palette"

const DARK_QUERY = "(prefers-color-scheme: dark)"

function pick<T extends string>(
  allowed: readonly T[],
  value: unknown,
  fallback: T,
): T {
  return allowed.includes(value as T) ? (value as T) : fallback
}

/** Будь-яке значення (зі сховища, з сервера) → коректний вигляд; невідомі поля — типові. */
export function parseAppearance(
  value: unknown,
  defaults: Appearance = DEFAULT_APPEARANCE,
): Appearance {
  const v =
    typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : {}
  return {
    palette: pick(PALETTES, v.palette, defaults.palette),
    theme: pick(THEME_MODES, v.theme, defaults.theme),
    density: pick(DENSITIES, v.density, defaults.density),
    sidebar: pick(SIDEBARS, v.sidebar, defaults.sidebar),
    language: pick(LANGUAGES, v.language, defaults.language),
  }
}

export function readStoredAppearance(
  defaults: Appearance = DEFAULT_APPEARANCE,
): Appearance {
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY)
    return parseAppearance(raw ? JSON.parse(raw) : null, defaults)
  } catch {
    return defaults
  }
}

/** Лише коректні поля: те, що користувач обрав сам. */
export function pickAppearance(value: unknown): Partial<Appearance> {
  const v =
    typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : {}
  const full = parseAppearance(v)
  return Object.fromEntries(
    (Object.keys(full) as (keyof Appearance)[])
      .filter((key) => v[key] === full[key])
      .map((key) => [key, full[key]]),
  )
}

function readChosen(): Partial<Appearance> {
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY)
    return pickAppearance(raw ? JSON.parse(raw) : null)
  } catch {
    return {}
  }
}

export function storeAppearance(appearance: Partial<Appearance>): void {
  try {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(appearance))
  } catch {
    // Приватний режим або заблоковане сховище: вигляд працює, лише не запам'ятовується.
  }
}

function readPalette(storageKey: string): Palette | null {
  try {
    return toPalette(localStorage.getItem(storageKey))
  } catch {
    return null
  }
}

function storePalette(storageKey: string, palette: Palette | null): void {
  try {
    if (palette) localStorage.setItem(storageKey, palette)
    else localStorage.removeItem(storageKey)
  } catch {
    // Сховище недоступне: палітра діє, лише при наступному відкритті спершу видно типову.
  }
}

export function isDark(theme: ThemeMode, prefersDark: boolean): boolean {
  return theme === "dark" || (theme === "system" && prefersDark)
}

export function applyAppearance(
  root: HTMLElement,
  appearance: Appearance,
  prefersDark: boolean,
): void {
  root.dataset.palette = appearance.palette
  root.classList.toggle("dark", isDark(appearance.theme, prefersDark))
  if (appearance.density === "compact") root.dataset.density = "compact"
  else delete root.dataset.density
  if (appearance.sidebar === "dark") root.dataset.sidebar = "dark"
  else delete root.dataset.sidebar
}

let current: Appearance = DEFAULT_APPEARANCE
/** Типові значення компанії (`initAppearance`). */
let base: Appearance = DEFAULT_APPEARANCE
/** Типові значення бренду поверх компанії. */
let brand: Partial<Appearance> = {}
/** Палітра проекту, яку обрав адміністратор; `null` — не обрана. */
let projectPalette: Palette | null = null
/** Палітра, яку зараз приміряють (`previewPalette`): лише на екрані, у вподобання не йде. */
let preview: Palette | null = null
/** Обране користувачем — перекриває типові. */
let chosen: Partial<Appearance> = {}
/** Сервер зберігає, що саме людина обрала сама (`setChosenKept`). */
let isChosenKept = false
const listeners = new Set<() => void>()

function notify(): void {
  listeners.forEach((listener) => {
    listener()
  })
}

function prefersDark(): boolean {
  return window.matchMedia(DARK_QUERY).matches
}

function apply(): void {
  applyAppearance(
    document.documentElement,
    preview ? { ...current, palette: preview } : current,
    prefersDark(),
  )
}

/** Шари від найслабшого: типове проекту в коді → бренд → палітра проекту → обране людиною. */
function compose(): Appearance {
  return { ...base, ...brand, palette: getProjectPalette(), ...chosen }
}

/** Перерахувати вигляд; `current` лишається тим самим об'єктом, якщо нічого не змінилось. */
function refresh(): boolean {
  const next = compose()
  if (
    (Object.keys(next) as (keyof Appearance)[]).every(
      (k) => next[k] === current[k],
    )
  )
    return false
  current = next
  apply()
  return true
}

export function getAppearance(): Appearance {
  return current
}

/** Лише те, що людина обрала сама; немає ключа — діє типове (для палітри — палітра проекту). */
export function getChosenAppearance(): Partial<Appearance> {
  return chosen
}

export function setAppearance(patch: Partial<Appearance>): void {
  chosen = { ...chosen, ...patch }
  current = compose()
  storeAppearance(chosen)
  apply()
  notify()
}

/** Замінити все обране людиною: чого в `next` немає, того вона не обирала. Так приходить вибір із сервера. */
export function setChosenAppearance(next: Partial<Appearance>): void {
  chosen = next
  storeAppearance(chosen)
  refresh()
  notify()
}

/** Забути обране людиною: `resetAppearance("palette")` — «Як у проекті», «Як у компанії» (ADR-0121, ADR-0123). */
export function resetAppearance(key: keyof Appearance): void {
  setChosenAppearance(
    Object.fromEntries(Object.entries(chosen).filter(([name]) => name !== key)),
  )
}

/**
 * Чи зберігає сервер, що саме людина обрала сама (`chosen`, ADR-0123): тоді забутий вибір не повернеться з наступним
 * входом. Ставить `syncPreferences` за відповіддю сервера; поки її немає — `false`.
 */
export function getChosenKept(): boolean {
  return isChosenKept
}

export function setChosenKept(isKept: boolean): void {
  if (isKept === isChosenKept) return
  isChosenKept = isKept
  notify()
}

/** Палітра, яку бачить кожен, хто не обрав собі свою. */
export function getProjectPalette(): Palette {
  return projectPalette ?? brand.palette ?? base.palette
}

/**
 * Палітра проекту з його сервера (ADR-0121): для всіх, хто не обрав собі іншу. Браузер її пам'ятає, тож
 * наступне відкриття малює її до відповіді сервера. `null` — адміністратор палітри не обирав. У React —
 * `useProjectPalette` з hooks/use-project-palette.
 */
export function setProjectPalette(palette: string | null): void {
  const next = toPalette(palette)
  if (palette && !next)
    console.warn(`erp-ui: unknown project palette "${palette}"`)
  storePalette(PROJECT_PALETTE_STORAGE_KEY, next)
  if (next === projectPalette) return
  projectPalette = next
  refresh()
  // І тоді, коли в людини своя палітра й вигляд не змінився: екран налаштувань показує палітру проекту.
  notify()
}

/**
 * Приміряти палітру на цій сторінці, нічого не зберігаючи; `null` — прибрати. `getAppearance` її не бачить,
 * тож вона не потрапляє ні у вподобання людини, ні на сервер.
 */
export function previewPalette(palette: Palette | null): void {
  if (palette === preview) return
  preview = palette
  apply()
}

/**
 * Типові значення компанії чи бренду (white-label): палітра з налаштувань компанії або з `GET /auth/methods` →
 * `branding`. Діють там, де користувач не обрав свого й немає палітри проекту; `null` — їх немає. Палітру браузер
 * пам'ятає до наступного відкриття (ADR-0123). У React — `useBrandAppearance` з erp/auth-layout.
 */
export function setBrandAppearance(patch: Partial<Appearance> | null): void {
  const previousPalette = getProjectPalette()
  brand = patch ?? {}
  storePalette(BRAND_PALETTE_STORAGE_KEY, toPalette(brand.palette))
  const isShownChanged = refresh()
  if (isShownChanged || getProjectPalette() !== previousPalette) notify()
}

export function subscribeAppearance(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * Читає збережений вигляд, застосовує його й стежить за системною темою. Викликати в main.tsx
 * до рендеру; `defaults` — типові значення компанії (палітра, щільність). Повертає функцію відписки.
 */
export function initAppearance(
  defaults: Appearance = DEFAULT_APPEARANCE,
): () => void {
  base = defaults
  preview = null
  projectPalette = readPalette(PROJECT_PALETTE_STORAGE_KEY)
  const lastBrandPalette = readPalette(BRAND_PALETTE_STORAGE_KEY)
  if (lastBrandPalette) brand = { ...brand, palette: lastBrandPalette }
  chosen = readChosen()
  current = compose()
  apply()
  const media = window.matchMedia(DARK_QUERY)
  const onChange = () => {
    if (current.theme === "system") apply()
  }
  media.addEventListener("change", onChange)
  return () => {
    media.removeEventListener("change", onChange)
  }
}

/**
 * Мова з вподобань → i18next: зміна в меню користувача одразу перемикає інтерфейс. Рядки мови
 * можуть довантажуватись (lib/i18n), тому звіряємо з останньою запитаною мовою, а не з поточною:
 * швидке «English → Українська» не лишить англійську, коли її рядки прийдуть пізніше. Мова поза
 * мовами проекту (`createI18n({ languages })`) — українська, а вибір у вподобаннях лишається
 * (ADR-0110, доповнення).
 */
export function syncLanguage(instance: i18n): () => void {
  let requested = instance.language
  // Мову змінили повз вподобання (напр. ra-core changeLocale) — наступна зміна вподобань її виправить.
  const onChanged = (lng: string) => {
    requested = lng
  }
  instance.on("languageChanged", onChanged)
  const update = () => {
    const shown = projectLanguage(
      current.language,
      projectLanguagesOf(instance),
    )
    if (requested === shown) return
    requested = shown
    void instance.changeLanguage(requested)
  }
  update()
  const unsubscribe = subscribeAppearance(update)
  return () => {
    unsubscribe()
    instance.off("languageChanged", onChanged)
  }
}
