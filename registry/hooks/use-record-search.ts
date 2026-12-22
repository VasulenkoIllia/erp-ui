import { keepPreviousData } from "@tanstack/react-query"
import {
  useGetList,
  useGetOne,
  type RaRecord,
  type SortPayload,
} from "@/registry/lib/ra-core"

import { useCompanyId } from "@/registry/hooks/use-company"
import { useDebouncedValue } from "@/registry/hooks/use-debounced-value"
import { isApiError } from "@/registry/lib/api"
import { companyScope } from "@/registry/lib/company-scope"
import type { ListFilter } from "@/registry/lib/list-state"
import {
  RECORD_SEARCH_DEBOUNCE_MS,
  RECORD_SEARCH_LIMIT,
  type RecordById,
  type RecordSearch,
} from "@/registry/lib/record-source"

/**
 * Дані вибору запису (UI40, ADR-0023): пошук на сервері й запис поточного значення.
 *
 * - `useRecordSearch` — перша сторінка `getList` ресурсу з пошуком `q` (SPEC §17), поки список
 *   відкрито; запит чекає паузу після останньої літери, попередні варіанти лишаються видимими.
 * - `useRecordById` — запис значення для підпису поля: щойно вибраний — без запиту, інакше `getOne`.
 */

// Живуть у lib/record-source, щоб поле вибору для свого сервера не тягнуло ra-core (ADR-0120); старий шлях лишається.
export { RECORD_SEARCH_DEBOUNCE_MS, RECORD_SEARCH_LIMIT }
export type { RecordById, RecordSearch }

export interface RecordSearchOptions {
  resource: string
  /** Текст поля пошуку як є: пробіли з країв не йдуть у запит. */
  query: string
  /** Постійні умови списку: лише активні, лише клієнти. */
  filter?: ListFilter
  sort?: SortPayload
  perPage?: number
  /** Шукати лише тоді, коли список відкрито. */
  enabled: boolean
}

const NO_FILTER: ListFilter = {}
const NO_RECORDS: readonly never[] = []

export function useRecordSearch<T extends RaRecord>({
  resource,
  query,
  filter = NO_FILTER,
  sort,
  perPage = RECORD_SEARCH_LIMIT,
  enabled,
}: RecordSearchOptions): RecordSearch<T> {
  const companyId = useCompanyId()
  const typed = query.trim()
  const debounced = useDebouncedValue(typed, RECORD_SEARCH_DEBOUNCE_MS)
  // Порожній пошук (стерли текст, список відкрили знову) — одразу, без паузи.
  const q = typed ? debounced : ""
  const {
    data,
    total,
    isPending,
    isFetching,
    isPlaceholderData,
    error,
    refetch,
  } = useGetList<T>(
    resource,
    {
      pagination: { page: 1, perPage },
      sort,
      filter: q ? { ...filter, q } : filter,
      meta: companyScope(companyId),
    },
    { enabled, placeholderData: keepPreviousData },
  )
  return {
    records: data ?? NO_RECORDS,
    total: total ?? data?.length ?? 0,
    isPending: enabled && isPending,
    isSearching: enabled && (isFetching || q !== typed),
    isStale: enabled && (q !== typed || isPlaceholderData),
    error,
    retry: () => {
      void refetch()
    },
    query: q,
  }
}

/**
 * Запис значення поля; `known` — щойно вибраний чи створений запис, тоді без запиту. Порожній рядок
 * (типове значення форми) — так само, як `null`: значення немає.
 */
export function useRecordById<T extends RaRecord>(
  resource: string,
  id: string | null,
  known: T | null,
): RecordById<T> {
  const companyId = useCompanyId()
  const isKnown = known !== null && String(known.id) === id
  const { data, isPending, error } = useGetOne<T>(
    resource,
    { id: id ?? "", meta: companyScope(companyId) },
    { enabled: Boolean(id) && !isKnown },
  )
  if (!id)
    return { record: null, isPending: false, isMissing: false, error: null }
  if (isKnown)
    return { record: known, isPending: false, isMissing: false, error: null }
  return {
    record: data ?? null,
    isPending: isPending && !error,
    isMissing: isApiError(error) && error.status === 404,
    error,
  }
}
