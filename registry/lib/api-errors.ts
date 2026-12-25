/**
 * Перелік кодів помилок API (ADR-0111, доповнює ADR-0002): коди верхнього рівня з HTTP-статусами й
 * спільні коди полів `fieldErrors`.
 *
 * - `API_ERROR_STATUS` — з яким статусом сервер віддає код; `CLIENT_ERROR_CODES` — коди, які ставить сам
 *   клієнт. Разом це всі `API_ERROR_CODES` з `lib/api`.
 * - `FIELD_ERROR_CODES` — коди, які може отримати будь-яка форма (для них форма запису має текст), і
 *   `unknown_field` для параметрів списку. Свої коди контракту (`period_locked`, `exceeds_debt`,
 *   `year_required`) лишаються в його файлі.
 * - Стиль кодів один: малі літери й `_`. Попередні написання (`tooLong`, `tooLarge`) клієнт кіта читає
 *   далі через `fieldErrorCode`, сервер шле нові.
 * - `zodFieldErrors` зводить помилку zod до кодів: сервер на TypeScript і моки віддають код, а не текст
 *   бібліотеки. Код, який схема задала сама (`{ error: "too_far" }`), лишається як є.
 */
import type { z } from "zod"

import type { API_ERROR_CODES } from "@/registry/lib/api"

type KnownApiErrorCode = (typeof API_ERROR_CODES)[number]

/** Коди, яких сервер не шле: мережі немає (`offline`) або крок входу з відповіді 200 (`status`). */
export const CLIENT_ERROR_CODES = [
  "offline",
  "challenge_required",
  "password_change_required",
  "factor_setup_required",
] as const satisfies readonly KnownApiErrorCode[]

/** Коди, які шле сервер: ключі `API_ERROR_STATUS`. */
export type ServerApiErrorCode = Exclude<
  KnownApiErrorCode,
  (typeof CLIENT_ERROR_CODES)[number]
>

/** Код помилки → HTTP-статус, з яким його віддає сервер. `server` — будь-який 5xx. */
export const API_ERROR_STATUS = {
  validation: 422,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  server: 500,
  captcha_required: 428,
  token_expired: 410,
  reauth_required: 403,
  factor_required: 409,
  last_owner: 409,
  impersonation_forbidden: 403,
  ip_not_allowed: 403,
  account_blocked: 403,
  transition_not_allowed: 422,
  method_not_allowed: 405,
  pin_limit: 422,
  restore_conflict: 409,
  request_id_reused: 409,
} as const satisfies Record<ServerApiErrorCode, number>

/** Спільні коди полів `fieldErrors`; для кодів форми `use-record-form` має текст. */
export const FIELD_ERROR_CODES = {
  required: "required",
  invalid: "invalid",
  duplicate: "duplicate",
  tooLong: "too_long",
  tooShort: "too_short",
  tooLarge: "too_large",
  tooSmall: "too_small",
  tooMany: "too_many",
  /** Поле, якого ресурс не має: параметр списку (`lib/list-params`) чи зайвий ключ суворої схеми. */
  unknownField: "unknown_field",
} as const

/** Попередні написання кодів полів: клієнт кіта читає їх далі, сервер шле нові. */
const LEGACY_FIELD_ERROR_CODES: Readonly<Record<string, string>> = {
  tooLong: FIELD_ERROR_CODES.tooLong,
  tooLarge: FIELD_ERROR_CODES.tooLarge,
  excludesCurrent: "excludes_current",
}

/** Код поля в чинному написанні: `tooLong` → `too_long`; чинний і невідомий — як є. */
export function fieldErrorCode(code: string): string {
  return Object.hasOwn(LEGACY_FIELD_ERROR_CODES, code)
    ? (LEGACY_FIELD_ERROR_CODES[code] ?? code)
    : code
}

/** Одне слово з малої літери — код, який задала схема; текст zod і свій текст («Required») — ні. */
const CODE_SHAPE = /^[a-z][A-Za-z0-9_]*$/
/** Найменша довжина, за якої «закоротке» означає «порожнє». */
const EMPTY_MIN = 1
const COLLECTION_ORIGINS: ReadonlySet<string> = new Set(["array", "set"])

const isMissing = (value: unknown) =>
  value === undefined || value === null || value === ""

function valueAt(input: unknown, path: readonly PropertyKey[]): unknown {
  let value = input
  for (const key of path) {
    if (typeof value !== "object" || value === null) return undefined
    value = (value as Record<PropertyKey, unknown>)[key]
  }
  return value
}

/** Код однієї помилки zod; `value` — значення поля, яке не пройшло схему. */
function zodIssueCode(issue: z.core.$ZodIssue, value: unknown): string {
  if (CODE_SHAPE.test(issue.message)) return fieldErrorCode(issue.message)
  if (isMissing(value)) return FIELD_ERROR_CODES.required
  if (issue.code === "too_big") {
    if (issue.origin === "string") return FIELD_ERROR_CODES.tooLong
    return COLLECTION_ORIGINS.has(issue.origin)
      ? FIELD_ERROR_CODES.tooMany
      : FIELD_ERROR_CODES.tooLarge
  }
  if (issue.code === "too_small") {
    // Порожній рядок (і самі пробіли після `trim`) чи порожній список там, де потрібен хоч один
    // елемент, — те саме, що незаповнене поле.
    const isEmpty = Number(issue.minimum) <= EMPTY_MIN
    if (issue.origin === "string")
      return isEmpty ? FIELD_ERROR_CODES.required : FIELD_ERROR_CODES.tooShort
    if (COLLECTION_ORIGINS.has(issue.origin))
      return isEmpty ? FIELD_ERROR_CODES.required : FIELD_ERROR_CODES.invalid
    return FIELD_ERROR_CODES.tooSmall
  }
  return FIELD_ERROR_CODES.invalid
}

/**
 * Помилка zod → `fieldErrors` відповіді 422: шлях поля (`lines.0.quantity`, без шляху — `_`) → код.
 * `input` — те, що розбирала схема: без нього незаповнене поле не відрізнити від хибного, і воно
 * отримує `invalid`. Кілька помилок одного поля — перша. Зайвий ключ суворої схеми — `unknown_field`
 * біля самого ключа.
 */
export function zodFieldErrors(
  error: z.ZodError,
  input?: unknown,
): Record<string, string> {
  const errors = new Map<string, string>()
  const add = (path: readonly PropertyKey[], code: string) => {
    const field = path.map(String).join(".") || "_"
    if (!errors.has(field)) errors.set(field, code)
  }
  for (const issue of error.issues) {
    if (issue.code === "unrecognized_keys") {
      for (const key of issue.keys)
        add([...issue.path, key], FIELD_ERROR_CODES.unknownField)
      continue
    }
    const value = input === undefined ? {} : valueAt(input, issue.path)
    add(issue.path, zodIssueCode(issue, value))
  }
  return Object.fromEntries(errors)
}
