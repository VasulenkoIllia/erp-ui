/**
 * Мови інтерфейсу без i18next і React (ADR-0093): перелік мов, локалі Intl і розбір рядка мови. Їх беруть
 * чисті файли — схеми й правила для сервера на TypeScript; `lib/i18n` реекспортує все звідси.
 */
export const LANGUAGES = ["uk", "en", "ru", "de"] as const
export type Language = (typeof LANGUAGES)[number]
export const DEFAULT_LANGUAGE = "uk" satisfies Language

/**
 * Мова інтерфейсу → локаль Intl для чисел, сум і дат (ADR-0110). Російська — без країни: `ru-UA` не ділить
 * чотиризначні числа на розряди («1200,00 USD»), а `ru` ділить, як українська («1 200,00 USD»). Німецька —
 * `de-DE`: у Швейцарії й Австрії розряди й дати інші.
 */
export const LOCALES: Record<Language, string> = {
  uk: "uk-UA",
  en: "en-GB",
  ru: "ru",
  de: "de-DE",
}

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.includes(value as Language)
}

/** Мова з рядка i18next ("uk", "en-GB" тощо) → підтримувана мова інтерфейсу. */
export function toLanguage(value: string | undefined): Language {
  const base = value?.split("-")[0]
  return isLanguage(base) ? base : DEFAULT_LANGUAGE
}

/**
 * Мова, якою показати інтерфейс чи документ (ADR-0110, доповнення): обрана, якщо вона серед мов проекту, інакше
 * українська. Збережений вибір людини не змінюється: поверне проект мову в перелік — повернеться й вона.
 */
export function projectLanguage(
  language: Language,
  languages: readonly Language[],
): Language {
  return languages.includes(language) ? language : DEFAULT_LANGUAGE
}
