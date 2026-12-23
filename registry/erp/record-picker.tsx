import type { RaRecord, SortPayload } from "@/registry/lib/ra-core"

import {
  RecordPickerField,
  type PickerFieldProps,
} from "@/registry/erp/record-picker-field"
import {
  PickerResults,
  useRecordPicker,
  type PickerCreate,
} from "@/registry/erp/record-picker-parts"
import type { ListFilter } from "@/registry/lib/list-state"

/**
 * Вибір запису (UI40, ADR-0023): компанія для контакту, відповідальний, клієнт рахунку.
 *
 * - Поле — кнопка з підписом вибраного запису (`role=combobox`); список із пошуком відкривається
 *   поверх сторінки, на телефоні — у нижній шторці (SPEC §9, UI38): шторка залежить від ширини
 *   екрана, а не контейнера. Пошук — на сервері (`getList` з `q`), перша сторінка; більше збігів —
 *   «Показано 20 з 134. Уточніть пошук.» Літера на закритому полі відкриває пошук із неї.
 * - Поки на екрані варіанти попереднього пошуку, Enter нічого не вибирає: «Шукаємо…» до відповіді.
 * - Значення — `id` запису (порожній рядок — те саме, що `null`); підпис поля — з щойно вибраного
 *   запису або `getOne`. Запис видалили — «Запис не знайдено» чи `missingLabel`, і можна вибрати
 *   інший.
 * - «Створити…» (`create`) — останній варіант списку з текстом пошуку: проект відкриває свою форму й
 *   ставить новий запис у значення. Без права — варіант неактивний із причиною (SPEC §8.4).
 * - Стани: порожнє, заповнене, завантаження підпису, помилка (`aria-invalid`), лише читання (поле
 *   читається й лишається у фокусі, SPEC §8.3), вимкнено; у списку — пошук, нічого не знайдено,
 *   помилка з повтором, немає доступу, офлайн. Кількість збігів чує скрінрідер (Combobox.Status).
 * - Після «Очистити» фокус — на полі.
 * - Вигляд — `erp/record-picker-field`; проекту зі своїм сервером — `erp/record-lookup` (ADR-0120).
 */

export interface RecordPickerCreate extends PickerCreate {
  /** Відкрити форму створення з текстом пошуку; новий запис проект ставить у значення сам. */
  onCreate: (query: string) => void
}

export interface RecordPickerProps<
  T extends RaRecord,
> extends PickerFieldProps {
  /** Ресурс API (ADR-0002): `organizations`. */
  resource: string
  /** `id` вибраного запису. */
  value: string | null
  onValueChange: (id: string | null, record: T | null) => void
  /** Текст варіанта й значення поля. */
  optionLabel: (record: T) => string
  /** Другий рядок варіанта: код ЄДРПОУ, місто. */
  optionDescription?: (record: T) => string | undefined
  /** Постійні умови списку: лише активні, лише клієнти. */
  filter?: ListFilter
  sort?: SortPayload
  /** Скільки варіантів показати; за замовчуванням 20. */
  perPage?: number
  create?: RecordPickerCreate
}

export function RecordPicker<T extends RaRecord>(props: RecordPickerProps<T>) {
  const { resource, create } = props
  const picker = useRecordPicker(props)
  return (
    <RecordPickerField
      {...props}
      picker={picker}
      renderResults={(results) => (
        <PickerResults {...results} resource={resource} create={create} />
      )}
    />
  )
}
