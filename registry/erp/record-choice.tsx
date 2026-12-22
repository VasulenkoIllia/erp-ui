import * as React from "react"
import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox"
import { PlusIcon } from "lucide-react"

import {
  openSearchFromLetter,
  useFieldRef,
  type PickerFieldKeyDown,
} from "@/registry/erp/picker-field"
import { errorStateKind, isApiError } from "@/registry/lib/api"
import { useFormat } from "@/registry/lib/format"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukRecords } from "@/registry/lib/i18n-uk-records"
import type {
  RecordById,
  RecordSearch,
  SourceRecord,
} from "@/registry/lib/record-source"
import { cn } from "@/registry/lib/utils"
import { Button } from "@/registry/ui/button"
import { ComboboxItem, ComboboxList } from "@/registry/ui/combobox"

/**
 * Вибір запису без джерела даних (ADR-0023, ADR-0120): стан поля, клавіші, варіанти списку, рядок стану й підпис. Без
 * ra-core: пошук і запис значення дають `erp/record-picker-parts` (шар даних кіта) чи `erp/record-lookup` (довідник
 * проекту).
 */

/** Варіант списку: запис або «Створити…». */
export type PickerItem<T> =
  { kind: "record"; record: T } | { kind: "create"; query: string }

export const sameItem = <T extends SourceRecord>(
  a: PickerItem<T>,
  b: PickerItem<T>,
) =>
  a.kind === "record" &&
  b.kind === "record" &&
  String(a.record.id) === String(b.record.id)

/** Підпис поля: вибраний запис, завантаження чи причина, чому підпису немає. */
function useValueText<T extends SourceRecord>(
  current: RecordById<T>,
  value: string | null,
  optionLabel: (record: T) => string,
  missingLabel: string | undefined,
): { label: string; muted: boolean } {
  const t = useErpUiT(ukRecords)
  if (value === null) return { label: "", muted: true }
  if (current.record)
    return { label: optionLabel(current.record), muted: false }
  if (current.isPending)
    return { label: t("recordPicker.loadingValue"), muted: true }
  if (current.isMissing)
    return { label: missingLabel ?? t("recordPicker.missing"), muted: true }
  // Як підпис у списку й шапці (`RecordLabel`): немає права читати довідник — не «збій».
  if (isApiError(current.error) && current.error.status === 403)
    return { label: t("recordPicker.valueForbidden"), muted: true }
  return { label: t("recordPicker.valueError"), muted: true }
}

/**
 * Рядок стану списку для очей і скрінрідера; «Знайдено N» — лише для скрінрідера. Поки на екрані
 * варіанти попереднього пошуку — «Шукаємо…», а не «нічого не знайдено» чи кількість старих збігів.
 */
function useStatusText<T>(search: RecordSearch<T>): {
  text: string
  visible: boolean
} {
  const t = useErpUiT(ukRecords)
  const format = useFormat()
  const shown = search.records.length
  if (search.error)
    return {
      text: t(`recordPicker.${errorStateKind(search.error)}`),
      visible: true,
    }
  if (search.isPending || search.isStale)
    return { text: t("recordPicker.searching"), visible: true }
  if (shown === 0)
    return {
      text: search.query
        ? t("recordPicker.emptyFor", { query: search.query })
        : t("recordPicker.empty"),
      visible: true,
    }
  if (search.total > shown)
    return {
      text: t("recordPicker.more", {
        shown: format.number(shown),
        total: format.number(search.total),
      }),
      visible: true,
    }
  return { text: t("recordPicker.found", { count: shown }), visible: false }
}

export interface RecordOptionsProps<T extends SourceRecord> {
  search: RecordSearch<T>
  itemText: (item: PickerItem<T>) => string
  optionDescription?: (record: T) => string | undefined
  listClassName?: string
}

/** Список варіантів із рядком стану й повтором. */
export function RecordOptions<T extends SourceRecord>({
  search,
  itemText,
  optionDescription,
  canCreate,
  deniedReason,
  listClassName,
}: RecordOptionsProps<T> & {
  /** Без права «Створити…» неактивне з причиною (SPEC §8.4). */
  canCreate: boolean
  deniedReason?: string
}) {
  const t = useErpUiT(ukRecords)
  const status = useStatusText(search)
  return (
    <>
      <ComboboxPrimitive.Status
        className={cn(
          status.visible
            ? "px-2.5 py-1.5 text-sm text-muted-foreground"
            : "sr-only",
        )}
      >
        {status.text}
      </ComboboxPrimitive.Status>
      {/* Без Empty Base UI пускає Escape порожнього списку далі, і закривається діалог
          форми (ADR-0027). Текст стану — у Status вище, тож Empty прихований. */}
      <ComboboxPrimitive.Empty hidden />
      {search.error ? (
        <div className="px-2.5 pb-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={search.retry}
          >
            {t("recordPicker.retry")}
          </Button>
        </div>
      ) : null}
      <ComboboxList className={listClassName}>
        {(item: PickerItem<T>) => {
          const isCreate = item.kind === "create"
          const description = isCreate
            ? canCreate
              ? undefined
              : (deniedReason ?? t("recordPicker.createDenied"))
            : optionDescription?.(item.record)
          return (
            <ComboboxItem
              key={isCreate ? "create" : String(item.record.id)}
              value={item}
              disabled={isCreate && !canCreate}
              className="items-start py-1.5 pointer-coarse:min-h-touch"
            >
              {isCreate ? <PlusIcon aria-hidden className="mt-0.5" /> : null}
              <span className="min-w-0">
                <span className="block break-words">{itemText(item)}</span>
                {description ? (
                  <span className="block text-xs text-muted-foreground">
                    {description}
                  </span>
                ) : null}
              </span>
            </ComboboxItem>
          )
        }}
      </ComboboxList>
    </>
  )
}

/** Клавіші поля й пошуку. */
function usePickerKeys({
  isStale,
  setQuery,
  open,
}: {
  isStale: boolean
  setQuery: (query: string) => void
  open: () => void
}) {
  const onFieldKeyDown: PickerFieldKeyDown = (event) => {
    openSearchFromLetter(event, (letter) => {
      setQuery(letter)
      open()
    })
  }
  // Enter на варіантах попереднього пошуку вибрав би запис не за текстом поля.
  const onSearchKeyDown: NonNullable<
    ComboboxPrimitive.Input.Props["onKeyDown"]
  > = (event) => {
    if (event.key !== "Enter" || !isStale) return
    event.preventBaseUIHandler()
    event.preventDefault()
  }
  return { onFieldKeyDown, onSearchKeyDown }
}

/** Варіанти списку: записи й «Створити…» з текстом пошуку; текст варіанта. */
function usePickerItems<T extends SourceRecord>(
  records: readonly T[],
  offersCreate: boolean,
  typed: string,
  optionLabel: (record: T) => string,
) {
  const t = useErpUiT(ukRecords)
  const items = React.useMemo<PickerItem<T>[]>(() => {
    const options = records.map((record): PickerItem<T> => ({
      kind: "record",
      record,
    }))
    return offersCreate
      ? [...options, { kind: "create", query: typed }]
      : options
  }, [records, offersCreate, typed])
  const itemText = (item: PickerItem<T>) =>
    item.kind === "record"
      ? optionLabel(item.record)
      : item.query
        ? t("recordPicker.create", { query: item.query })
        : t("recordPicker.createNew")
  return { items, itemText }
}

/**
 * Стан поля до запиту даних: чи відкрито список, текст пошуку, щойно вибраний запис. За ним
 * `erp/record-picker-parts` чи `erp/record-lookup` питає сервер, а `RecordPickerField` малює поле.
 */
export function usePickerState<T extends SourceRecord>({
  readOnly,
  disabled,
  onBlur,
  ref,
}: {
  readOnly?: boolean
  disabled?: boolean
  onBlur?: () => void
  ref?: React.Ref<HTMLButtonElement>
}) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const [picked, setPicked] = React.useState<T | null>(null)
  // Синхронно: blur кнопки, коли фокус іде в щойно відкритий список, — ще не вихід із поля.
  const openRef = React.useRef(false)
  const [fieldRef, setFieldRef] = useFieldRef(ref)

  // Закрити список — вийти з поля (перевірка форми), крім «Створити…»: людина ще заповнює поле.
  // Base UI закриває список після вибору ще раз — його вже закрив `select`.
  const changeOpen = (next: boolean, leaving = true) => {
    if (next && (readOnly || disabled)) return
    if (!next && !openRef.current) return
    openRef.current = next
    setOpen(next)
    if (next) return
    setQuery("")
    if (leaving) onBlur?.()
  }
  return {
    open,
    query,
    setQuery,
    picked,
    setPicked,
    openRef,
    fieldRef,
    setFieldRef,
    changeOpen,
  }
}

export type PickerState<T extends SourceRecord> = ReturnType<
  typeof usePickerState<T>
>

/** Вибір у полі: варіанти, підпис значення, клавіші, вибрати й очистити — усе, що малює `RecordPickerField`. */
export function useRecordChoice<T extends SourceRecord>({
  state,
  search,
  current,
  valueId,
  onPick,
  optionLabel,
  missingLabel,
  onCreate,
}: {
  state: PickerState<T>
  search: RecordSearch<T>
  current: RecordById<T>
  valueId: string | null
  onPick: (record: T | null) => void
  optionLabel: (record: T) => string
  missingLabel?: string
  onCreate?: (query: string) => void
}) {
  const { open, query, setQuery, setPicked, fieldRef, changeOpen } = state
  const { items, itemText } = usePickerItems(
    search.records,
    onCreate !== undefined,
    query.trim(),
    optionLabel,
  )
  const selected = React.useMemo<PickerItem<T> | null>(
    () => (current.record ? { kind: "record", record: current.record } : null),
    [current.record],
  )
  const text = useValueText(current, valueId, optionLabel, missingLabel)
  const select = (item: PickerItem<T> | null) => {
    if (!item) return
    if (item.kind === "create") {
      changeOpen(false, false)
      onCreate?.(item.query)
      return
    }
    setPicked(item.record)
    onPick(item.record)
    // Після нового значення: перевірка форми при виході з поля бачить уже його.
    changeOpen(false)
  }
  const keys = usePickerKeys({
    isStale: search.isStale,
    setQuery,
    open: () => {
      changeOpen(true)
    },
  })
  const clear = () => {
    setPicked(null)
    onPick(null)
    // Кнопка зникає разом зі значенням — фокус лишається на полі (WCAG 2.4.3).
    fieldRef.current?.focus()
  }
  return {
    open,
    query,
    setQuery,
    search,
    items,
    selected,
    text,
    valueId,
    openRef: state.openRef,
    setFieldRef: state.setFieldRef,
    changeOpen,
    select,
    itemText,
    ...keys,
    clear,
  }
}

export type RecordChoice<T extends SourceRecord> = ReturnType<
  typeof useRecordChoice<T>
>
