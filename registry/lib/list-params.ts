/**
 * Краї параметрів списку (ADR-0111, доповнює ADR-0002): що сервер відхиляє і як клієнт це читає.
 *
 * - `perPage` понад стелю адреси — 422 `validation` з `fieldErrors: { perPage: "too_large" }`: сервер
 *   сторінку не обрізає. Стеля ресурсу — `MAX_PER_PAGE`; службові стрічки (журнал аудиту, сповіщення,
 *   сесії, входи, доставки вебхуків) мають свою, `FEED_MAX_PER_PAGE`. Клієнт кіта більше не просить:
 *   `getMany` ділить добірку по `MAX_PER_PAGE`.
 * - Фільтр за полем, якого ресурс не має, — 422 `validation` з кодом `unknown_field` біля ключа, як він
 *   прийшов: `{ salary_gte: "unknown_field" }`. Сортування за таким полем — `{ sort: "unknown_field" }`,
 *   сума (`sumOf`) — `{ sumOf: "unknown_field" }`. Сервер невідомого не пропускає: помилка в назві дала б
 *   неповний чи порожній список або нульову суму без пояснення.
 * - `listParamErrors` — ця перевірка для моків і сервера на TypeScript. `staleListParams` читає таку
 *   відповідь на клієнті: які ключі фільтра прибрати й чи скинути сортування (`templates/list-report`).
 */
import {
  isApiError,
  LIST_SUM_PARAM,
  MAX_PER_PAGE,
  parseFilterKey,
  parseSort,
  RESERVED_LIST_PARAMS,
} from "@/registry/lib/api"
import { FIELD_ERROR_CODES } from "@/registry/lib/api-errors"

/** Стеля `perPage` службових стрічок: журнал аудиту, сповіщення, сесії, входи, доставки вебхуків. */
export const FEED_MAX_PER_PAGE = 100

/** Параметр пошуку списку: поле ресурсу так не називають. */
const SEARCH_PARAM = "q"
const SORT_PARAM = "sort"
const PER_PAGE_PARAM = "perPage"

/**
 * Помилки параметрів списку для відповіді 422 або `null`, коли все гаразд. `fields` — поля ресурсу, за
 * якими він фільтрує, сортує й рахує суми; `null` — ресурс їх не називає, тож перевіряється лише розмір
 * сторінки. `maxPerPage` — стеля адреси, коли вона менша за загальну.
 */
export function listParamErrors(
  sp: URLSearchParams,
  fields: ReadonlySet<string> | null,
  maxPerPage: number = MAX_PER_PAGE,
): Record<string, string> | null {
  // Map, а не об'єкт: ключ запиту на кшталт `__proto__` теж має стати помилкою.
  const errors = new Map<string, string>()
  if (Number(sp.get(PER_PAGE_PARAM)) > maxPerPage)
    errors.set(PER_PAGE_PARAM, FIELD_ERROR_CODES.tooLarge)
  if (fields) {
    for (const key of new Set(sp.keys()))
      if (
        !RESERVED_LIST_PARAMS.has(key) &&
        key !== SEARCH_PARAM &&
        !fields.has(parseFilterKey(key).field)
      )
        errors.set(key, FIELD_ERROR_CODES.unknownField)
    if (parseSort(sp.get(SORT_PARAM)).some(({ field }) => !fields.has(field)))
      errors.set(SORT_PARAM, FIELD_ERROR_CODES.unknownField)
    // Порожнє значення сервер пропускає, як і розбір запиту (`fromSearchParams`).
    const sums = sp.getAll(LIST_SUM_PARAM).filter(Boolean)
    if (sums.some((field) => !fields.has(field)))
      errors.set(LIST_SUM_PARAM, FIELD_ERROR_CODES.unknownField)
  }
  return errors.size ? Object.fromEntries(errors) : null
}

/** Що у запиті списку сервер не знає: ключі фільтра, як вони пішли в запит, і сортування. */
export interface StaleListParams {
  readonly filter: readonly string[]
  readonly sort: boolean
}

/** Відповідь 422 про невідоме поле фільтра чи сортування; інша помилка — `null`. */
export function staleListParams(error: unknown): StaleListParams | null {
  if (!isApiError(error) || error.status !== 422 || !error.fieldErrors)
    return null
  const unknown = Object.entries(error.fieldErrors)
    .filter(([, code]) => code === FIELD_ERROR_CODES.unknownField)
    .map(([key]) => key)
  const filter = unknown.filter((key) => !RESERVED_LIST_PARAMS.has(key))
  const sort = unknown.includes(SORT_PARAM)
  // Лише `sumOf` чи інший службовий параметр: прибирати зі стану списку нічого.
  return filter.length || sort ? { filter, sort } : null
}
