import {
  FilterBarView,
  type FilterBarViewProps,
} from "@/registry/erp/filter-bar-parts"
import { lazyWithPreload } from "@/registry/lib/lazy"
import { RecordLabels } from "@/registry/lib/record-label"

/**
 * Панель фільтрів списку (UI03, SPEC §7 List Report, ADR-0017): пошук, кнопка «Фільтри» з
 * лічильником, чипи активних фільтрів і місце для меню видів.
 *
 * - `value` — фільтри списку з пошуком `q` (ListState.filter); зміни йдуть одним `onValueChange`.
 * - Пошук застосовується через 300 мс після введення, з `{ replace: true }`: кожна літера не стає
 *   записом в історії.
 * - Фільтри редагуються в панелі: поповер на широкому контейнері, нижня шторка на вузькому (UI38);
 *   без `filters` кнопки «Фільтри» немає.
 * - Чип — назва й значення фільтра та кнопка «Прибрати»; після неї фокус іде на сусідній чип або
 *   на «Фільтри» (WCAG 2.4.3). «Скинути фільтри» прибирає всі, пошук лишає.
 * - Вигляд — `erp/filter-bar-parts`; проекту зі своїм сервером — `erp/list-filters` (ADR-0120).
 */

export type FilterBarProps = Omit<FilterBarViewProps, "panel" | "renderRecord">

// Форма тягне календар і поля сум: окремим чанком, поки браузер вільний чи при наведенні (ADR-0009).
const FilterPanelForm = lazyWithPreload(() =>
  import("./filter-panel").then((m) => m.FilterPanelForm),
)

export function FilterBar(props: FilterBarProps) {
  return (
    <FilterBarView
      {...props}
      panel={FilterPanelForm}
      renderRecord={({ resource, labelField }, ids) => (
        <RecordLabels resource={resource} labelField={labelField} ids={ids} />
      )}
    />
  )
}
