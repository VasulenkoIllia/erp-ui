import {
  FilterBarView,
  type FilterBarViewProps,
} from "@/registry/erp/filter-bar-parts"
import type { FilterDefinition, RecordFilter } from "@/registry/lib/filters"
import { lazyWithPreload } from "@/registry/lib/lazy"

/**
 * Панель фільтрів для проекту зі своїм сервером (ADR-0120): та сама, що `erp/filter-bar`, без ra-core. Пошук, «Фільтри»
 * з лічильником (поповер, на вузькому контейнері — нижня шторка), чипи з «Прибрати» й «Скинути фільтри».
 *
 *   const list = useListState({ params, onParamsChange, defaults, tabs, filters })
 *   <ListFilters filters={filters} value={list.state.filter} onValueChange={list.setFilter} searchPlaceholder="Номер" />
 *
 * - Види фільтрів: варіанти, період, діапазон суми й запис довідника проекту (`lookup` з `RecordSource`).
 * - `value` — плоский об'єкт параметрів (`{ client: ["17"], date_gte: "2026-01-01" }`): як перекласти його в запит до
 *   свого сервера, вирішує проект.
 */

/** Фільтри без виду `record`: той бере ресурс шару даних кіта. */
export type ListFilterDefinition = Exclude<FilterDefinition, RecordFilter>

export interface ListFiltersProps extends Omit<
  FilterBarViewProps,
  "filters" | "panel" | "renderRecord"
> {
  filters: readonly ListFilterDefinition[]
}

// Форма тягне календар і поля сум: окремим чанком, як в erp/filter-bar (ADR-0009).
const ListFiltersForm = lazyWithPreload(() =>
  import("./filter-panel-parts").then((m) => m.FilterPanelView),
)

export function ListFilters(props: ListFiltersProps) {
  return <FilterBarView {...props} panel={ListFiltersForm} />
}
