/**
 * Кого засіяти в тестову базу бекенду перед перевіркою (ADR-0126): дві компанії, чотири ролі й шість людей.
 * Записів тут немає: перевірка створює їх сама через звичайні адреси, як і решту ролей.
 *
 * Файл нічого не імпортує, тож його бере й сервер на TypeScript, а для іншої мови дані друкує Node (команда —
 * у посібнику кіта, «Перевірка бекенду»).
 *
 * Лише тестова база: власник із засіву має всі права. Пароль дає проект (змінна середовища), у коді його немає.
 */

export type ConformanceCompanyKey = "north" | "south"
export type ConformancePersonKey =
  "owner" | "manager" | "viewer" | "stranger" | "nobody" | "colleague"
export type ConformanceRoleKey = "owner" | "manager" | "viewer" | "empty"

export interface ConformanceCompany {
  readonly key: ConformanceCompanyKey
  readonly name: string
  /** Мова компанії: за її правилами сервер сортує рядки (ADR-0111). */
  readonly language: "uk"
  /** Базова валюта: у ній документ без `exchange`, решта — за курсом (ADR-0071). */
  readonly currency: "UAH"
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
  north: {
    key: "north",
    name: "Перевірка Північ",
    language: "uk",
    currency: "UAH",
  },
  south: {
    key: "south",
    name: "Перевірка Південь",
    language: "uk",
    currency: "UAH",
  },
} as const satisfies Record<ConformanceCompanyKey, ConformanceCompany>

/** Назви ролей: за ними перевірка знаходить засіяну роль у `GET /roles`, бо `id` дає сервер. */
export const CONFORMANCE_ROLE_NAMES = {
  owner: "Перевірка: усі права",
  manager: "Перевірка: люди й ролі",
  viewer: "Перевірка: лише перегляд",
  empty: "Перевірка: без прав",
} as const satisfies Record<ConformanceRoleKey, string>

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
  /** Керує людьми й ролями «Північ», але записи лише дивиться: дати більше, ніж має сам, не може. */
  manager: person("manager", "Перевірка Керівник", [
    { company: "north", role: "manager" },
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
  /** Кому перевірка міняє роль, кого блокує й виводить; наприкінці кожного сценарію знову без прав. */
  colleague: person("colleague", "Перевірка Колега", [
    { company: "north", role: "empty" },
  ]),
} as const satisfies Record<ConformancePersonKey, ConformancePerson>

/** Адреси людей відкриті разом із кодом кіта, а «Власник» може все: короткий пароль підібрали б. */
const PASSWORD_MIN_LENGTH = 12

const ROLE_KEYS = ["owner", "manager", "viewer", "empty"] as const

/**
 * Дані для засіву; `resources` — ресурси, які перевіряє драйвер (`contacts`, `organizations`…), `password` — той
 * самий, що в драйвері, від 12 символів.
 */
export function conformanceSeed(
  resources: readonly string[],
  password: string,
): ConformanceSeed {
  // Змінної середовища могло не бути: людина з порожнім паролем і всіма правами гірша за зупинку.
  if (password.length < PASSWORD_MIN_LENGTH)
    throw new Error(
      `conformanceSeed: пароль людей — від ${String(PASSWORD_MIN_LENGTH)} символів`,
    )
  const canRead = resources.map((resource) => `${resource}:read`)
  const permissions: Record<ConformanceRoleKey, readonly string[]> = {
    owner: ["*"],
    manager: ["users:*", "roles:*", ...canRead],
    viewer: canRead,
    empty: [],
  }
  return {
    companies: Object.values(CONFORMANCE_COMPANIES),
    roles: ROLE_KEYS.map((key) => ({
      key,
      name: CONFORMANCE_ROLE_NAMES[key],
      permissions: permissions[key],
    })),
    people: Object.values(CONFORMANCE_PEOPLE).map((item) => ({
      ...item,
      password,
    })),
  }
}
