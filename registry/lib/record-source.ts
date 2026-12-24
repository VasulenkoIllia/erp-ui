/**
 * Довідник сервера проекту для вибору запису й фільтра за записом (ADR-0120): як знайти записи за текстом, як
 * прочитати їх за `id` і як назвати. Запити робить проект, тож кіт не знає ні адрес, ні формату відповіді.
 *
 *   const clients: RecordSource<Client> = {
 *     search: (q, { limit, signal }) => getJson(`/api/clients?q=${encodeURIComponent(q)}&limit=${limit}`, signal),
 *     load: (ids, { signal }) => getJson(`/api/clients?ids=${ids.map(encodeURIComponent).join()}`, signal),
 *     label: (client) => client.name,
 *   }
 *
 * - Один опис на довідник — константою поза компонентом: ним користуються і поле, і фільтр.
 * - Кинута помилка — «Не вдалося завантажити», збій мережі (`TypeError` від `fetch`) — «Немає з'єднання». Пошук має
 *   кнопку повтору, а підпис значення питаємо знову, коли з'єднання повернулось або список відкрили.
 * - Записи залежать ще від чогось (компанія, вид довідника) — `key` на полі й панелі фільтрів: той самий `id` в іншому
 *   наборі — інший запис.
 * - Стан пошуку (`RecordSearch`, `RecordById`) — спільний із вибором запису на шарі даних кіта
 *   (`hooks/use-record-search`): вигляд поля один.
 */

/** Запис довідника; `id` числом чи рядком — як у проекті. */
export interface SourceRecord {
  id: string | number
}

/** Сторінка знайденого; `total` — скільки всього збігів, якщо сервер їх рахує. */
export interface RecordSearchPage<T> {
  records: readonly T[]
  total?: number
}

// Методи, а не поля-функції: `RecordSource<Client>` підходить туди, де тип запису не важливий (опис фільтра).
export interface RecordSource<T extends SourceRecord = SourceRecord> {
  /**
   * Знайти записи за текстом (без пробілів з країв); порожній текст — перші записи. `limit` — скільки показує
   * список; `signal` скасовує запит, коли людина ввела далі чи закрила список.
   */
  search(
    query: string,
    options: { limit: number; signal: AbortSignal },
  ): Promise<RecordSearchPage<T>>
  /** Записи за `id` (рядками: з адреси вони приходять рядками); видаленого у відповіді немає. */
  load(
    ids: readonly string[],
    options: { signal: AbortSignal },
  ): Promise<readonly T[]>
  /** Назва запису: текст варіанта, поля й чипа. */
  label(record: T): string
  /** Другий рядок варіанта: код ЄДРПОУ, місто. */
  description?(record: T): string | undefined
}

/** Пауза після останньої літери — як у пошуку FilterBar. */
export const RECORD_SEARCH_DEBOUNCE_MS = 300
/** Скільки варіантів показує список; решту знаходить уточнений пошук. */
export const RECORD_SEARCH_LIMIT = 20

/** Стан пошуку варіантів. */
export interface RecordSearch<T> {
  records: readonly T[]
  /** Скільки всього збігів на сервері: більше за `records` — підказка уточнити пошук. */
  total: number
  /** Перших варіантів ще немає. */
  isPending: boolean
  /** Чекаємо паузу чи відповідь, а на екрані — попередні варіанти. */
  isSearching: boolean
  /** Показані варіанти — не для тексту поля пошуку: пауза ще йде чи відповідь на новий текст не прийшла. */
  isStale: boolean
  error: unknown
  retry: () => void
  /** Текст, за яким шукали; варіанти — його, коли `isStale` немає. */
  query: string
}

/** Запис значення поля для підпису. */
export interface RecordById<T> {
  record: T | null
  isPending: boolean
  /** Запису немає (видалили). */
  isMissing: boolean
  error: unknown
}
