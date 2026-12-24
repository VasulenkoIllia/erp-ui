import * as React from "react"

import { useDebouncedValue } from "@/registry/hooks/use-debounced-value"
import { ApiError, isApiError } from "@/registry/lib/api"
import {
  RECORD_SEARCH_DEBOUNCE_MS,
  RECORD_SEARCH_LIMIT,
  type RecordById,
  type RecordSearch,
  type RecordSearchPage,
  type RecordSource,
  type SourceRecord,
} from "@/registry/lib/record-source"
import { describeError } from "@/registry/lib/request-failure"

/**
 * Дані довідника проекту (`RecordSource`, ADR-0120) без бібліотеки даних: пошук варіантів і записи за `id`.
 *
 * - Новий текст чи закритий список скасовує попередній запит (`signal`), а його запізніла відповідь нічого не міняє.
 * - Кожне відкриття списку питає сервер знову: щойно створений запис і нові умови видно одразу.
 * - Назву, яку не вдалося прочитати, питаємо знову: поле — коли з'єднання повернулось або список відкрили, чип фільтра —
 *   коли з'єднання повернулось.
 * - Опис довідника, створений у рендері заново, запитів не повторює: важливі лише текст, `id` і повтор.
 */

const NO_RECORDS: readonly never[] = []

/** Збій мережі (`TypeError` від `fetch`) — «Немає з'єднання», як у запитах кіта; решту помилок видно в консолі. */
function requestError(error: unknown, request: string): unknown {
  if (isApiError(error)) return error
  console.error(`erp-ui: ${request} failed`, describeError(error))
  return error instanceof TypeError
    ? new ApiError(0, { code: "offline", message: "Network error" })
    : error
}

/**
 * Відповідь довідника — список записів. Інша форма (`{ data }`, масив замість сторінки, порожнє тіло) — помилка в
 * консолі й «Не вдалося завантажити», а не «нічого не знайдено» з пропозицією створити дублікат.
 */
function assertRecords(records: unknown, expected: string): void {
  if (!Array.isArray(records)) throw new Error(`expected ${expected}`)
}

/** Номер відкриття списку: відповідь попереднього відкриття в новому не показуємо. */
function useOpening(enabled: boolean): number {
  const [opening, setOpening] = React.useState({ enabled, count: 0 })
  if (opening.enabled !== enabled)
    setOpening({ enabled, count: opening.count + (enabled ? 1 : 0) })
  return opening.count
}

interface SearchAnswer<T> {
  opening: number
  /** Який саме запит відповів: текст і повтор. */
  request: string
  records: readonly T[]
  total: number
  error: unknown
}

export function useSourceSearch<T extends SourceRecord>({
  source,
  query,
  limit = RECORD_SEARCH_LIMIT,
  enabled,
}: {
  source: RecordSource<T>
  /** Текст поля пошуку як є. */
  query: string
  limit?: number
  /** Шукати лише тоді, коли список відкрито. */
  enabled: boolean
}): RecordSearch<T> {
  const typed = query.trim()
  const debounced = useDebouncedValue(typed, RECORD_SEARCH_DEBOUNCE_MS)
  // Порожній пошук (стерли текст, список відкрили знову) — одразу, без паузи.
  const q = typed ? debounced : ""
  const opening = useOpening(enabled)
  const [attempt, setAttempt] = React.useState(0)
  const [answer, setAnswer] = React.useState<SearchAnswer<T> | null>(null)
  const request = JSON.stringify([attempt, q])

  // `async`: синхронно кинута помилка — така сама відмова.
  const search = React.useEffectEvent(async (signal: AbortSignal) => {
    const page = (await source.search(q, { limit, signal })) as
      RecordSearchPage<T> | null | undefined
    assertRecords(page?.records, "search() → { records: [...] }")
    return page as RecordSearchPage<T>
  })
  React.useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const { signal } = controller
    search(signal).then(
      ({ records, total }) => {
        if (signal.aborted) return
        const known = total ?? records.length
        setAnswer({ opening, request, records, total: known, error: null })
      },
      (error: unknown) => {
        if (signal.aborted) return
        setAnswer({
          opening,
          request,
          records: NO_RECORDS,
          total: 0,
          error: requestError(error, "record search"),
        })
      },
    )
    return () => {
      controller.abort()
    }
  }, [enabled, opening, request])

  const shown = answer?.opening === opening ? answer : null
  const isFetching = enabled && shown?.request !== request
  const isSearching = isFetching || (enabled && q !== typed)
  return {
    records: shown?.records ?? NO_RECORDS,
    total: shown?.total ?? 0,
    isPending: isFetching && !shown?.records.length,
    isSearching,
    isStale: isSearching,
    error: isFetching ? null : (shown?.error ?? null),
    retry: () => {
      setAttempt((current) => current + 1)
    },
    query: q,
  }
}

export interface SourceRecords<T> {
  /** Знайдені записи; поки вантажаться інші `id`, попередні лишаються. */
  records: readonly T[]
  isPending: boolean
  error: unknown
}

/**
 * Записи довідника за `id` — підписи чипа чи поля одним запитом; без `id` запиту немає. Невдалий запит повторюється,
 * коли з'єднання повернулось або змінився `opening` (номер відкриття списку).
 */
export function useSourceRecords<T extends SourceRecord>(
  source: RecordSource<T>,
  ids: readonly string[],
  opening = 0,
): SourceRecords<T> {
  const [answer, setAnswer] = React.useState<{
    key: string
    records: readonly T[]
    error: unknown
  } | null>(null)
  const [attempt, setAttempt] = React.useState({ count: 0, opening })
  const isFailed = Boolean(answer?.error)
  if (attempt.opening !== opening)
    setAttempt({ count: attempt.count + (isFailed ? 1 : 0), opening })
  const key = JSON.stringify([attempt.count, ids])
  React.useEffect(() => {
    if (!isFailed) return
    const retry = () => {
      setAttempt((now) => ({ ...now, count: now.count + 1 }))
    }
    window.addEventListener("online", retry)
    return () => {
      window.removeEventListener("online", retry)
    }
  }, [isFailed])

  const load = React.useEffectEvent(async (signal: AbortSignal) => {
    const records = await source.load(ids, { signal })
    assertRecords(records, "load() → [...]")
    return records
  })
  const isEmpty = ids.length === 0
  React.useEffect(() => {
    if (isEmpty) return
    const controller = new AbortController()
    const { signal } = controller
    load(signal).then(
      (records) => {
        if (!signal.aborted) setAnswer({ key, records, error: null })
      },
      (error: unknown) => {
        if (signal.aborted) return
        const failure = requestError(error, "record load")
        setAnswer({ key, records: NO_RECORDS, error: failure })
      },
    )
    return () => {
      controller.abort()
    }
  }, [key, isEmpty])
  const isPending = !isEmpty && answer?.key !== key
  return {
    records: answer?.records ?? NO_RECORDS,
    isPending,
    error: isPending ? null : (answer?.error ?? null),
  }
}

/** Запис значення поля; `known` — щойно вибраний чи переданий проектом запис, тоді без запиту. */
export function useSourceRecordById<T extends SourceRecord>(
  source: RecordSource<T>,
  id: string | null,
  known: T | null,
  isOpen: boolean,
): RecordById<T> {
  const isKnown = known !== null && String(known.id) === id
  const { records, isPending, error } = useSourceRecords(
    source,
    id === null || isKnown ? NO_RECORDS : [id],
    useOpening(isOpen),
  )
  if (id === null || isKnown)
    return {
      record: isKnown ? known : null,
      isPending: false,
      isMissing: false,
      error: null,
    }
  const record = records.find((item) => String(item.id) === id) ?? null
  return {
    record,
    isPending: isPending && !record,
    isMissing: !record && !isPending && error === null,
    error,
  }
}
