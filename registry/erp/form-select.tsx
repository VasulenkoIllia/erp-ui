import * as React from "react"

import type { FormControlProps } from "@/registry/lib/form-control"
import { useErpUiT } from "@/registry/lib/i18n"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/registry/ui/select"

/** Значення варіанта: рядок, число (id з бази) чи null («не вибрано»). */
export type FormSelectValue = string | number | null

export interface FormSelectItem<TValue extends FormSelectValue> {
  value: TValue
  label: string
}

/**
 * Доступна назва списку: `id` під `<label>` (так дає `FormField`), а без форми — `aria-label` чи
 * `aria-labelledby`. Без жодного з них список без назви, тож тип вимагає одне.
 */
type FormSelectName =
  { id: string } | { "aria-label": string } | { "aria-labelledby": string }

type FormSelectProps<TValue extends FormSelectValue> =
  FormSelectFields<TValue> & FormSelectName

interface FormSelectFields<TValue extends FormSelectValue> extends Omit<
  Partial<FormControlProps>,
  "id"
> {
  id?: string
  "aria-label"?: string
  "aria-labelledby"?: string
  items: readonly FormSelectItem<TValue>[]
  value: TValue
  onValueChange: (value: TValue) => void
  /** Поле покинуто: список закрили (для react-hook-form, `mode: "onTouched"`). */
  onBlur?: () => void
  ref?: React.Ref<HTMLButtonElement>
  placeholder?: string
  /**
   * Назва значення, з яким запис відкрили, коли в `items` його вже немає (вимкнений запис довідника): її знає сам
   * запис. Значення, яке поле бачило в списку, воно назве й без неї; без назви видно саме значення.
   */
  missingLabel?: string
}

/** Нічого не вибрано: порожній рядок форми — те саме, що `null`. */
const isBlank = (value: FormSelectValue | undefined) =>
  value === null || value === undefined || value === ""

/**
 * Вибране значення, якого в `items` немає, — пунктом списку; `undefined` — воно там є чи нічого не вибрано. Назву поле
 * пам'ятає для кожного значення, яке в ньому стояло: «Скасувати зміни» може повернути й те, що зникло.
 */
function useMissingItem<TValue extends FormSelectValue>(
  items: readonly FormSelectItem<TValue>[],
  value: TValue,
  missingLabel: string | undefined,
): FormSelectItem<TValue> | undefined {
  const listed = items.find((item) => item.value === value)
  const [labels, setLabels] = React.useState<ReadonlyMap<TValue, string>>(
    () => new Map(listed ? [[value, listed.label]] : []),
  )
  if (listed && labels.get(value) !== listed.label)
    setLabels(new Map(labels).set(value, listed.label))
  if (listed || isBlank(value)) return undefined
  // Спершу побачене: `missingLabel` називає значення запису, а в полі може стояти вже інше зникле.
  return { value, label: labels.get(value) ?? missingLabel ?? String(value) }
}

/** «Реклама · немає в списку»: у вузькому полі коротшає назва, а не помітка; у списку рядок переноситься. */
function MissingLabel({
  label,
  isInList,
}: {
  label: string
  isInList: boolean
}) {
  const t = useErpUiT()
  return (
    <span className={isInList ? "whitespace-normal" : "flex min-w-0 gap-1"}>
      <span className={isInList ? undefined : "truncate"}>{label}</span>{" "}
      <span className="shrink-0 text-muted-foreground">
        · {t("common.notInList")}
      </span>
    </span>
  )
}

/**
 * Вибір одного значення з короткого списку для `FormField` (тип, статус, варіант поля розширення).
 * Список забирає фокус, тож «покинуто» — коли його закрили, а не коли відкрили: інакше помилка
 * обов'язкового поля з'являлась би посеред вибору. `ref` — на кнопку поля (фокус на помилці).
 *
 * Без форми — теж: `<FormSelect aria-label="Постачальник" items={…} value={id} onValueChange={setId} />`.
 * Значення — рядок чи число (id з бази) без перетворень: що в `items`, те й прийде в `onValueChange`.
 * Файл не тягне ні react-hook-form, ні ra-core (ADR-0099).
 *
 * Вибраний варіант зник зі списку (колега вимкнув запис довідника, перелік перечитано) — значення не змінюється саме:
 * воно лишається в полі й першим пунктом із поміткою «немає в списку», поки людина не вибере інше (ADR-0124). Зберегти
 * його можна: чи приймати вимкнене, вирішує сервер. Поки в `items` немає жодного варіанта (ще вантажаться), помітки немає.
 */
export function FormSelect<TValue extends FormSelectValue>({
  items,
  value,
  onValueChange,
  onBlur,
  ref,
  placeholder,
  missingLabel,
  readOnly,
  disabled,
  ...aria
}: FormSelectProps<TValue>) {
  const missing = useMissingItem(items, value, missingLabel)
  // Без варіантів список ще вантажиться, а в полі лише для читання вибирати нічого: помітка збивала б.
  const isNoted = !readOnly && items.some((item) => !isBlank(item.value))
  const shown = missing ? [missing, ...items] : items
  const textOf = (item: FormSelectItem<TValue>, isInList: boolean) =>
    item === missing && isNoted ? (
      <MissingLabel label={item.label} isInList={isInList} />
    ) : (
      item.label
    )
  return (
    <Select
      items={shown}
      value={value}
      onValueChange={(next) => {
        onValueChange(next as TValue)
      }}
      onOpenChange={(open) => {
        if (!open) onBlur?.()
      }}
      readOnly={readOnly}
      disabled={disabled}
    >
      <SelectTrigger {...aria} ref={ref} className="w-full">
        <SelectValue placeholder={placeholder}>
          {missing ? textOf(missing, false) : undefined}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {shown.map((item) => (
          <SelectItem
            key={`${typeof item.value}:${String(item.value)}`}
            value={item.value}
            // Текст пункту в ui/select не стискається: помітка довгої назви зрізалась би краєм списку.
            className={item === missing ? "*:first:shrink" : undefined}
          >
            {textOf(item, true)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
