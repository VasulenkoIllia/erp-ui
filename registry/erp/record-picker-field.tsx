import * as React from "react"
import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox"
import { ChevronDownIcon, XIcon } from "lucide-react"

import { PICKER_FIELD_CLASS } from "@/registry/erp/picker-field"
import {
  sameItem,
  type RecordChoice,
  type RecordOptionsProps,
} from "@/registry/erp/record-choice"
import { useBreakpoint } from "@/registry/hooks/use-breakpoint"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukRecords } from "@/registry/lib/i18n-uk-records"
import type { SourceRecord } from "@/registry/lib/record-source"
import { cn } from "@/registry/lib/utils"
import { Button } from "@/registry/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
} from "@/registry/ui/combobox"
import { Input } from "@/registry/ui/input"
import { InputGroupAddon } from "@/registry/ui/input-group"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/registry/ui/sheet"
import { Spinner } from "@/registry/ui/spinner"

/**
 * Вигляд поля вибору запису (UI40, ADR-0023, ADR-0120): кнопка з підписом, список із пошуком поверх сторінки, на
 * телефоні — нижня шторка. Без ra-core: стан, пошук і запис значення (`picker`) дає `erp/record-picker` чи
 * `erp/record-lookup`.
 */

/** Пропси поля, спільні для обох джерел даних. */
export interface PickerFieldProps {
  /** Назва поля: заголовок шторки на телефоні й назва поля пошуку. */
  label: string
  placeholder?: string
  searchPlaceholder?: string
  /** Підпис значення, якого сервер не віддав: чужий запис, а не видалений (ADR-0039). */
  missingLabel?: string
  /** Кнопка «Очистити» біля заповненого поля. */
  clearable?: boolean
  required?: boolean
  /** Немає права змінювати — поле лише для читання (SPEC §8.3). */
  readOnly?: boolean
  disabled?: boolean
  id?: string
  "aria-invalid"?: boolean | "true" | "false"
  "aria-describedby"?: string
  /** Поле покинули: закрили список чи пішли з поля — для перевірки форми (react-hook-form). */
  onBlur?: () => void
  /**
   * Кнопка поля: фокус на полі з помилкою (react-hook-form) і після форми створення. Обидва — через
   * один callback-ref (приклад — демо «Вибір і реквізити»).
   */
  ref?: React.Ref<HTMLButtonElement>
  className?: string
}

export interface RecordPickerFieldProps<T extends SourceRecord> extends Omit<
  PickerFieldProps,
  "ref" | "missingLabel"
> {
  picker: RecordChoice<T>
  optionDescription?: (record: T) => string | undefined
  /** Список варіантів — `RecordOptions` із правом на «Створити…». */
  renderResults: (props: RecordOptionsProps<T>) => React.ReactNode
}

const FIELD_CLASS = cn("h-control", PICKER_FIELD_CLASS)

export function RecordPickerField<T extends SourceRecord>({
  picker,
  optionDescription,
  renderResults,
  label,
  placeholder,
  searchPlaceholder,
  clearable = false,
  required,
  readOnly,
  disabled,
  id,
  onBlur,
  className,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: RecordPickerFieldProps<T>) {
  const aria = {
    // Без `id` немає й `<label htmlFor>`: назву дає `label`.
    "aria-label": id ? undefined : label,
    "aria-invalid": ariaInvalid,
    "aria-describedby": ariaDescribedBy,
  }
  const t = useErpUiT(ukRecords)
  const phone = useBreakpoint() === "phone"
  const sheetId = React.useId()
  const { open, changeOpen, openRef, search, valueId, text } = picker

  if (readOnly)
    return (
      <Input
        id={id}
        readOnly
        value={valueId === null ? "—" : text.label}
        className={className}
        {...aria}
      />
    )

  const canClear = clearable && valueId !== null && !disabled
  const fieldProps = {
    id,
    ref: picker.setFieldRef,
    className: FIELD_CLASS,
    onBlur: () => {
      if (!openRef.current) onBlur?.()
    },
    ...aria,
  }
  const fieldContent = (
    <>
      <span
        className={cn(
          "min-w-0 truncate",
          text.muted && "text-muted-foreground",
          // Місце для «Очистити» між підписом і стрілкою.
          canClear && "me-7",
        )}
      >
        {text.label || placeholder || t("recordPicker.placeholder")}
      </span>
      <ChevronDownIcon
        aria-hidden
        className="ms-auto size-4 shrink-0 text-muted-foreground"
      />
    </>
  )
  const root = {
    items: picker.items,
    filter: null,
    value: picker.selected,
    onValueChange: picker.select,
    inputValue: picker.query,
    onInputValueChange: picker.setQuery,
    itemToStringLabel: picker.itemText,
    isItemEqualToValue: sameItem,
    open,
    onOpenChange: (next: boolean) => {
      changeOpen(next)
    },
    required,
    disabled,
    autoHighlight: true,
  }
  const searchInput = (
    <ComboboxInput
      showTrigger={false}
      aria-label={t("recordPicker.search", { label })}
      placeholder={searchPlaceholder ?? t("recordPicker.searchPlaceholder")}
      onKeyDown={picker.onSearchKeyDown}
    >
      {search.isSearching && !search.isPending ? (
        <InputGroupAddon align="inline-end">
          <Spinner aria-hidden />
        </InputGroupAddon>
      ) : null}
    </ComboboxInput>
  )
  const results = renderResults({
    search,
    itemText: picker.itemText,
    optionDescription,
    // У шторці прокручується сам список (listbox), а не обгортка без фокусованих елементів.
    listClassName: phone
      ? "max-h-none min-h-0 flex-1 overflow-y-auto p-0"
      : undefined,
  })

  const field = phone ? (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        changeOpen(next)
      }}
    >
      <SheetTrigger
        render={
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-controls={sheetId}
            aria-required={required || undefined}
            disabled={disabled}
            {...fieldProps}
          />
        }
      >
        {fieldContent}
      </SheetTrigger>
      <SheetContent
        id={sheetId}
        side="bottom"
        className="max-h-[calc(100dvh-2rem)] gap-0" // erp-ui: allow-raw-value — відступ 1 rem від верху екрана, як у шторці фільтрів
      >
        <SheetHeader className="pb-2">
          <SheetTitle>{label}</SheetTitle>
        </SheetHeader>
        <Combobox {...root} inline>
          <div className="px-4 pb-2">{searchInput}</div>
          <div className="flex min-h-0 flex-1 flex-col px-3 pb-4">
            {results}
          </div>
        </Combobox>
      </SheetContent>
    </Sheet>
  ) : (
    <Combobox {...root}>
      <ComboboxPrimitive.Trigger
        {...fieldProps}
        onKeyDown={picker.onFieldKeyDown}
      >
        {fieldContent}
      </ComboboxPrimitive.Trigger>
      <ComboboxContent aria-label={label} className="min-w-72">
        {searchInput}
        {results}
      </ComboboxContent>
    </Combobox>
  )

  return (
    <div
      data-slot="record-picker"
      className={cn("relative min-w-0", className)}
    >
      {field}
      {canClear ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="absolute end-8 top-1/2 -translate-y-1/2"
          aria-label={t("recordPicker.clear", { label })}
          onClick={picker.clear}
        >
          <XIcon aria-hidden />
        </Button>
      ) : null}
    </div>
  )
}
