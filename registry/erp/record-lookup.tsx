import {
  RecordOptions,
  usePickerState,
  useRecordChoice,
} from "@/registry/erp/record-choice"
import {
  RecordPickerField,
  type PickerFieldProps,
} from "@/registry/erp/record-picker-field"
import {
  useSourceRecordById,
  useSourceSearch,
} from "@/registry/hooks/use-record-source"
import type { RecordSource, SourceRecord } from "@/registry/lib/record-source"

/**
 * Вибір запису для проекту зі своїм сервером (ADR-0120): те саме поле, що `erp/record-picker`, а пошук, підпис
 * значення й формат відповіді — у довіднику проекту (`RecordSource`, lib/record-source). Без ra-core.
 *
 *   <RecordLookup source={clients} label="Клієнт" value={clientId} onValueChange={setClientId}
 *     create={{ onCreate: (text) => openClientForm(text) }} />
 *
 * - Значення — `id` запису як у проекті: число лишається числом. Порожній рядок — те саме, що `null`.
 * - Підпис значення: щойно вибраний запис, `record` (проект уже має запис: відкрита картка, щойно створений) або
 *   `source.load`. Видалений — «Запис не знайдено».
 * - «Створити «…»» — останній варіант списку: форму відкриває проект і ставить новий запис у `value` і `record`. Без
 *   права — `deniedReason`: варіант видно, але він неактивний із причиною (SPEC §8.4).
 * - Стани списку — як у `erp/record-picker`: пошук, нічого не знайдено, «Показано 20 з 134», помилка з повтором, офлайн.
 */

export interface RecordLookupCreate {
  /** Відкрити форму створення з текстом пошуку. */
  onCreate: (query: string) => void
  /** Чому створити не можна; без причини — можна. */
  deniedReason?: string
}

export interface RecordLookupProps<
  T extends SourceRecord,
> extends PickerFieldProps {
  source: RecordSource<T>
  value: T["id"] | null
  onValueChange: (id: T["id"] | null, record: T | null) => void
  /** Запис значення, якщо проект його вже має: підпис без запиту. */
  record?: T | null
  /** Скільки варіантів показати; за замовчуванням 20. */
  limit?: number
  create?: RecordLookupCreate
}

export function RecordLookup<T extends SourceRecord>({
  source,
  value,
  onValueChange,
  record = null,
  limit,
  create,
  ref,
  ...field
}: RecordLookupProps<T>) {
  const { readOnly, disabled, onBlur, missingLabel } = field
  const state = usePickerState<T>({ readOnly, disabled, onBlur, ref })
  const valueId = String(value ?? "") || null
  const search = useSourceSearch({
    source,
    query: state.query,
    limit,
    enabled: state.open,
  })
  const isValue = (known: T | null) =>
    known !== null && String(known.id) === valueId
  const current = useSourceRecordById(
    source,
    valueId,
    isValue(record) ? record : state.picked,
    state.open,
  )
  const picker = useRecordChoice({
    state,
    search,
    current,
    valueId,
    onPick: (picked: T | null) => {
      onValueChange(picked ? picked.id : null, picked)
    },
    optionLabel: (item) => source.label(item),
    missingLabel,
    onCreate: create?.onCreate,
  })
  return (
    <RecordPickerField
      {...field}
      picker={picker}
      optionDescription={(item) => source.description?.(item)}
      renderResults={(results) => (
        <RecordOptions
          {...results}
          canCreate={create?.deniedReason === undefined}
          deniedReason={create?.deniedReason}
        />
      )}
    />
  )
}
