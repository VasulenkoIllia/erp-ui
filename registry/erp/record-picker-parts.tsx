import type { RaRecord } from "@/registry/lib/ra-core"

import {
  RecordOptions,
  sameItem,
  usePickerState,
  useRecordChoice,
  type PickerItem,
  type RecordOptionsProps,
} from "@/registry/erp/record-choice"
import type { RecordPickerProps } from "@/registry/erp/record-picker"
import { useHasPermission } from "@/registry/hooks/use-me"
import {
  useRecordById,
  useRecordSearch,
} from "@/registry/hooks/use-record-search"

/**
 * Частина `erp/record-picker` (ADR-0023): пошук, запис значення й право на «Створити…» із шару даних кіта. Стан поля,
 * клавіші й варіанти без ra-core — `erp/record-choice` (ADR-0120).
 */

export { sameItem, type PickerItem }

export interface PickerCreate {
  /** Дія прав ресурсу (ADR-0014); за замовчуванням `create`. */
  access?: string
  /** Чому недоступно без права: «Створювати організації може роль «Менеджер»». */
  deniedReason?: string
}

export function PickerResults<T extends RaRecord>({
  create,
  resource,
  ...results
}: RecordOptionsProps<T> & { create?: PickerCreate; resource: string }) {
  const canCreate = useHasPermission(resource, create?.access ?? "create")
  return (
    <RecordOptions
      {...results}
      canCreate={canCreate}
      deniedReason={create?.deniedReason}
    />
  )
}

/** Стан поля: список, пошук, значення й клавіші. */
export function useRecordPicker<T extends RaRecord>({
  resource,
  value,
  onValueChange,
  optionLabel,
  filter,
  sort,
  perPage,
  create,
  missingLabel,
  readOnly,
  disabled,
  onBlur,
  ref,
}: RecordPickerProps<T>) {
  const state = usePickerState<T>({ readOnly, disabled, onBlur, ref })
  const valueId = value || null
  const search = useRecordSearch<T>({
    resource,
    query: state.query,
    filter,
    sort,
    perPage,
    enabled: state.open,
  })
  const current = useRecordById<T>(resource, valueId, state.picked)
  return useRecordChoice({
    state,
    search,
    current,
    valueId,
    onPick: (record) => {
      onValueChange(record ? String(record.id) : null, record)
    },
    optionLabel,
    missingLabel,
    onCreate: create?.onCreate,
  })
}
