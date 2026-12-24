import {
  FilterPanelView,
  type FilterPanelFormProps,
  type RecordFilterFieldProps,
} from "@/registry/erp/filter-panel-parts"
import { RecordPicker } from "@/registry/erp/record-picker"
import { recordOptionTexts } from "@/registry/lib/record-label"

/**
 * Форма панелі фільтрів FilterBar (UI03, ADR-0017) з вибором запису ресурсу (`erp/record-picker`). Поля, чернетка й
 * «Застосувати» — `erp/filter-panel-parts`.
 */

export type { FilterPanelFormProps }

function RecordFilterField({
  id,
  definition,
  value,
  onValueChange,
}: RecordFilterFieldProps) {
  return (
    <RecordPicker
      id={id}
      resource={definition.resource}
      label={definition.label}
      value={value}
      onValueChange={onValueChange}
      {...recordOptionTexts(definition.labelField, definition.descriptionField)}
      filter={definition.filter}
      clearable
    />
  )
}

export function FilterPanelForm(props: FilterPanelFormProps) {
  return <FilterPanelView {...props} recordField={RecordFilterField} />
}
