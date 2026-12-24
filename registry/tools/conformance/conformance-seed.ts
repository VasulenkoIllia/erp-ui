/**
 * Кого засіяти в тестову базу бекенду перед перевіркою (ADR-0126): дві компанії, три ролі й чотири людини.
 * Записів тут немає: перевірка створює їх сама через звичайні адреси.
 *
 * Файл нічого не імпортує, тож його бере й сервер на TypeScript, а для іншої мови дані друкує Node (команда —
 * у посібнику кіта, «Перевірка бекенду»).
 *
 * Лише тестова база: власник із засіву має всі права. Пароль дає проект (змінна середовища), у коді його немає.
 */

export type ConformanceCompanyKey = "north" | "south"
export type ConformancePersonKey = "owner" | "viewer" | "stranger" | "nobody"
export type ConformanceRoleKey = "owner" | "viewer" | "empty"

export interface ConformanceCompany {
  readonly key: ConformanceCompanyKey
  readonly name: string
  /** Мова компанії: за її правилами сервер сортує рядки (ADR-0111). */
  readonly language: "uk"
}

export interface ConformanceRole {
  readonly key: ConformanceRoleKey
  readonly name: string
  readonly permissions: readonly string[]
}

export interface ConformancePerson {
  readonly key: ConformancePersonKey
  readonly name: string
  readonly email: string
  /** Де працює і з якою роллю; перша компанія — типова (`companyId` у `GET /me`). */
  readonly companies: readonly {
    readonly company: ConformanceCompanyKey
    readonly role: ConformanceRoleKey
  }[]
}

export interface ConformanceSeed {
  readonly companies: readonly ConformanceCompany[]
  readonly roles: readonly ConformanceRole[]
  readonly people: readonly (ConformancePerson & {
    readonly password: string
  })[]
}

export const CONFORMANCE_COMPANIES = {
  north: { key: "north", name: "Перевірка Північ", language: "uk" },
  south: { key: "south", name: "Перевірка Південь", language: "uk" },
} as const satisfies Record<ConformanceCompanyKey, ConformanceCompany>

const person = (
  key: ConformancePersonKey,
  name: string,
  companies: ConformancePerson["companies"],
): ConformancePerson => ({
  key,
  name,
  email: `conformance-${key}@erp-ui.example`,
  companies,
})

/** Без другого кроку й без тимчасового пароля: вхід — одним запитом. */
export const CONFORMANCE_PEOPLE = {
  /** Усі права в обох компаніях. */
  owner: person("owner", "Перевірка Власник", [
    { company: "north", role: "owner" },
    { company: "south", role: "owner" },
  ]),
  /** Типова компанія — «Південь», де може все; у «Північ» лише дивиться: права — компанії запиту, а не типової. */
  viewer: person("viewer", "Перевірка Глядач", [
    { company: "south", role: "owner" },
    { company: "north", role: "viewer" },
  ]),
  /** Лише «Південь»: записів «Північ» бачити не має. */
  stranger: person("stranger", "Перевірка Сторонній", [
    { company: "south", role: "owner" },
  ]),
  /** Працює в «Північ», але роль без жодного права. */
  nobody: person("nobody", "Перевірка Без прав", [
    { company: "north", role: "empty" },
  ]),
} as const satisfies Record<ConformancePersonKey, ConformancePerson>

/**
 * Дані для засіву; `resources` — ресурси, які перевіряє драйвер (`contacts`, `organizations`…), `password` — той
 * самий, що в драйвері.
 */
export function conformanceSeed(
  resources: readonly string[],
  password: string,
): ConformanceSeed {
  // Змінної середовища могло не бути: людина з порожнім паролем і всіма правами гірша за зупинку.
  if (!password) throw new Error("conformanceSeed: потрібен пароль людей")
  return {
    companies: Object.values(CONFORMANCE_COMPANIES),
    roles: [
      { key: "owner", name: "Перевірка: усі права", permissions: ["*"] },
      {
        key: "viewer",
        name: "Перевірка: лише перегляд",
        permissions: resources.map((resource) => `${resource}:read`),
      },
      { key: "empty", name: "Перевірка: без прав", permissions: [] },
    ],
    people: Object.values(CONFORMANCE_PEOPLE).map((item) => ({
      ...item,
      password,
    })),
  }
}
