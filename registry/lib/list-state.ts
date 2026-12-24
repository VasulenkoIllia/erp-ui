/**
 * Стан списку без React (SPEC §7 List Report, ADR-0017): вкладка-статус, фільтри й сортування.
 *
 * - В адресі сторінки — тим самим синтаксисом, що й запит до API (ADR-0002):
 *   `?view=<id>&tab=overdue&client=A&client=B&amount_gte=1000000&q=агро&sort=-date`.
 *   Вкладка й сортування за замовчуванням в адресу не пишуться.
 * - `view` — збережений вид (lib/saved-views), з якого почали; стан може від нього відрізнятись
 *   («змінено»).
 * - Збережений вид зберігає той самий рядок параметрів без `view` (`listParamsOf`).
 * - Порівняння станів не залежить від порядку ключів і значень і від того, рядок чи число:
 *   після адреси всі значення — рядки.
 * - Подання (`layout`: таблиця, дошка, календар) — лише в списку з `defaults.layouts` (ADR-0091): перше
 *   подання за замовчуванням, в адресу не пишеться, невідоме — перше. Без `layouts` ключ `layout` —
 *   звичайне поле фільтра, як раніше.
 */
import { formatSort, parseSort, type FilterValue } from "@/registry/lib/api"
import type { DataTableSort } from "@/registry/lib/data-table-core"
import type { StaleListParams } from "@/registry/lib/list-params"

export type ListFilter = Record<string, FilterValue>

export interface ListState {
  /** Вкладка-статус (`ListTab.id`). */
  tab: string
  /** Фільтри панелі й пошук `q`, без фільтра вкладки. */
  filter: ListFilter
  sort: DataTableSort
  /** Подання списку (ключ із `ListDefaults.layouts`); немає — список без подань. */
  layout?: string
}

/** Те, що відновлюється, коли параметрів в адресі немає. */
export interface ListDefaults extends Pick<ListState, "tab" | "sort"> {
  /** Поля, за якими сервер сортує; `sort` з адреси за іншим полем — сортування за замовчуванням. */
  sortFields?: readonly string[]
  /** Ключі подань списку; перше — за замовчуванням. */
  layouts?: readonly string[]
}

/** Вкладка-статус: підпис і фільтр, який вона додає до запиту («Прострочені» → status=overdue). */
export interface ListTab {
  id: string
  label: string
  filter: ListFilter
}

export const VIEW_PARAM = "view"
export const TAB_PARAM = "tab"
export const LAYOUT_PARAM = "layout"
const SORT_PARAM = "sort"
/** Ці ключі — не фільтри: їх не можна назвати полем фільтра. */
const RESERVED = new Set([VIEW_PARAM, TAB_PARAM, SORT_PARAM, "page", "perPage"])
/** Ключі з адреси, які не стають полями об'єкта фільтра. */
const UNSAFE_KEYS = new Set(["", "__proto__", "constructor", "prototype"])

/** Ключ адреси — не поле фільтра: службовий, а `layout` — у списку з поданнями. */
const isListKey = (key: string, defaults: ListDefaults) =>
  RESERVED.has(key) ||
  (key === LAYOUT_PARAM && Boolean(defaults.layouts?.length))

/** Подання за замовчуванням — перше; без подань — немає. */
const defaultLayout = (defaults: ListDefaults) => defaults.layouts?.[0]

const sameSort = (a: DataTableSort, b: DataTableSort) =>
  a.field === b.field && a.order === b.order

function sortToParam(sort: DataTableSort): string {
  return formatSort([
    { field: sort.field, order: sort.order === "DESC" ? "desc" : "asc" },
  ])
}

function sortFromParam(
  value: string | null,
  fields: readonly string[] | undefined,
): DataTableSort | null {
  const [first] = parseSort(value)
  if (!first?.field || (fields && !fields.includes(first.field))) return null
  return { field: first.field, order: first.order === "desc" ? "DESC" : "ASC" }
}

/** Значення фільтра як відсортований список рядків; порожні — без них. */
function filterStrings(value: FilterValue): string[] {
  const values = Array.isArray(value) ? value : [value]
  return values
    .filter((item) => item !== undefined && item !== null && item !== "")
    .map(String)
    .sort()
}

/** Фільтр без порожніх значень, ключі й значення за порядком: однакові фільтри — однаковий рядок. */
function canonicalFilter(filter: ListFilter): string {
  return JSON.stringify(
    Object.keys(filter)
      .sort()
      .map((key) => [key, filterStrings(filter[key])] as const)
      .filter(([, values]) => values.length > 0),
  )
}

export function sameListState(a: ListState, b: ListState): boolean {
  return (
    a.tab === b.tab &&
    a.layout === b.layout &&
    sameSort(a.sort, b.sort) &&
    canonicalFilter(a.filter) === canonicalFilter(b.filter)
  )
}

/** Стан → параметри адреси: фільтри, вкладка, подання й сортування, якщо не за замовчуванням, і вид. */
export function listStateToParams(
  state: ListState,
  defaults: ListDefaults,
  view?: string | null,
): URLSearchParams {
  const params = new URLSearchParams()
  if (view) params.set(VIEW_PARAM, view)
  if (state.tab !== defaults.tab) params.set(TAB_PARAM, state.tab)
  if (
    state.layout !== undefined &&
    state.layout !== defaultLayout(defaults) &&
    defaults.layouts?.includes(state.layout)
  )
    params.set(LAYOUT_PARAM, state.layout)
  for (const key of Object.keys(state.filter).sort()) {
    if (isListKey(key, defaults)) continue
    for (const value of filterStrings(state.filter[key]))
      params.append(key, value)
  }
  if (!sameSort(state.sort, defaults.sort))
    params.set(SORT_PARAM, sortToParam(state.sort))
  return params
}

/**
 * Параметри адреси → стан; чого немає — за замовчуванням. Вкладку, якої немає в `tabs`, і подання,
 * якого немає в `defaults.layouts`, теж.
 */
export function listStateFromParams(
  params: URLSearchParams,
  defaults: ListDefaults,
  tabs?: readonly ListTab[],
): ListState {
  const filter: ListFilter = {}
  for (const key of new Set(params.keys())) {
    if (isListKey(key, defaults) || UNSAFE_KEYS.has(key)) continue
    const values = params.getAll(key).filter(Boolean)
    if (values.length) filter[key] = values.length > 1 ? values : values[0]
  }
  const tab = params.get(TAB_PARAM)
  const known = tab !== null && (!tabs || tabs.some((t) => t.id === tab))
  const state: ListState = {
    tab: known ? tab : defaults.tab,
    filter,
    sort:
      sortFromParam(params.get(SORT_PARAM), defaults.sortFields) ??
      defaults.sort,
  }
  const layouts = defaults.layouts
  if (layouts?.length) {
    const layout = params.get(LAYOUT_PARAM)
    state.layout =
      layout !== null && layouts.includes(layout) ? layout : layouts[0]
  }
  return state
}

/**
 * Стан без того, чого сервер не знає (422 `unknown_field`, ADR-0111): названі ключі фільтра панелі
 * прибрано, сортування — за замовчуванням. `null` — прибрати нічого: поле належить вкладці чи
 * постійному фільтру списку, а сортування вже за замовчуванням.
 */
export function withoutStaleParams(
  state: ListState,
  defaults: ListDefaults,
  stale: StaleListParams,
): { state: ListState; dropped: StaleListParams } | null {
  const filter = stale.filter.filter((key) => Object.hasOwn(state.filter, key))
  const sort = stale.sort && !sameSort(state.sort, defaults.sort)
  if (!filter.length && !sort) return null
  return {
    state: {
      ...state,
      filter: Object.fromEntries(
        Object.entries(state.filter).filter(([key]) => !filter.includes(key)),
      ),
      sort: sort ? defaults.sort : state.sort,
    },
    dropped: { filter, sort },
  }
}

/** Чи є в адресі параметри списку: ні — сторінку відкрили «начисто», діє вид за замовчуванням. */
export function hasListParams(params: URLSearchParams): boolean {
  for (const key of params.keys()) {
    if (key !== "page" && key !== "perPage") return true
  }
  return false
}

/** Рядок параметрів для збереженого виду: стан без `view`. */
export function listParamsOf(state: ListState, defaults: ListDefaults): string {
  return listStateToParams(state, defaults).toString()
}

/** Стан збереженого виду з його рядка параметрів. */
export function listStateOf(
  params: string,
  defaults: ListDefaults,
  tabs?: readonly ListTab[],
): ListState {
  return listStateFromParams(new URLSearchParams(params), defaults, tabs)
}

/** Фільтр запиту до API: фільтр вкладки поверх фільтрів панелі. */
export function listQueryFilter(
  state: Pick<ListState, "tab" | "filter">,
  tabs: readonly ListTab[],
): ListFilter {
  const tab = tabs.find((t) => t.id === state.tab)
  return { ...state.filter, ...tab?.filter }
}
