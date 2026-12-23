import * as React from "react"
import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"

import { cn } from "@/registry/lib/utils"

/**
 * Сегментований перемикач (ADR-0118): ряд кнопок, з яких вибрана одна, — «Таблиця | Дошка», «Усі | Мої»,
 * «Відкрито | Лише читання | Закрито». Кілька значень — прапорці; панелі сторінки — `ui/tabs`.
 *
 * - Радіогрупа Base UI: одна зупинка Tab, стрілки між варіантами, `name` віддає значення формі.
 * - Назва групи обов'язкова, тип її вимагає: `aria-label` чи `aria-labelledby` (у `FormField` — `labelId`).
 * - Керований режим — `value` з першого рендера; нічого не вибрано — `null`, а не `undefined` (радіогрупа Base UI
 *   не переходить з некерованого режиму в керований).
 * - Вимкнено — уся група (`disabled`) чи один варіант. Лише читання (`readOnly`, поле без прав, SPEC §8.3) — у
 *   порядку Tab, пунктирна рамка, як у прапорців кіта. Помилка — `aria-invalid`, червона рамка.
 * - Вибраний сегмент — фон, тінь і рамка `--input` (≥ 3:1), а не лише колір; у forced-colors — підкреслення.
 * - Висота — з токена щільності; на дотиковому екрані зона натиску ≥ `--touch-min` (SPEC §9).
 * - Вузький контейнер: сегменти переносяться рядками; `fullWidth` — ділять ширину порівну, підпис переноситься.
 * - Сегмент лише з іконкою — `ariaLabel` варіанта.
 * - `className` — на обгортці (місце в розмітці сторінки); решта пропсів, зокрема `id` і `data-*`, — на радіогрупі.
 */

interface SegmentedOption<Value extends string> {
  value: Value
  label: React.ReactNode
  /** Назва для скрінрідера, коли `label` лише іконка. */
  ariaLabel?: string
  disabled?: boolean
}

/** `<label for>` радіогрупу не називає, тож назва — лише `aria-label` чи `aria-labelledby`. */
type GroupName = { "aria-label": string } | { "aria-labelledby": string }

type SegmentedControlProps<Value extends string> = Omit<
  RadioGroup.Props<Value | null>,
  "value" | "defaultValue" | "onValueChange" | "children" | "className"
> & {
  options: readonly SegmentedOption<Value>[]
  /** `null` — нічого не вибрано (обов'язкове поле, яке ще не заповнили). */
  value?: Value | null
  defaultValue?: Value | null
  /** `eventDetails.cancel()` скасовує вибір, як у радіогрупі Base UI. */
  onValueChange?: (
    value: Value,
    eventDetails: RadioGroup.ChangeEventDetails,
  ) => void
  /** Сегменти ділять ширину контейнера порівну. */
  fullWidth?: boolean
  className?: string
} & GroupName

const SEGMENT =
  "relative inline-flex min-w-0 items-center justify-center gap-1.5 rounded-md border border-transparent px-3 py-0.5 text-center text-sm font-medium text-muted-foreground transition-colors outline-none select-none pointer-coarse:touch-target hover:not-data-checked:not-data-readonly:not-data-disabled:text-foreground focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring data-checked:border-input data-checked:bg-card data-checked:text-foreground data-checked:shadow-xs dark:data-checked:bg-input/30 data-disabled:opacity-50 forced-colors:data-checked:underline forced-colors:data-checked:decoration-2 forced-colors:data-checked:underline-offset-4 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

function SegmentedControl<Value extends string>({
  options,
  onValueChange,
  fullWidth = false,
  className,
  ...props
}: SegmentedControlProps<Value>) {
  // Base UI ставить зупинку Tab при монтуванні: значення, що прийшло пізніше, лишило б її на невибраному варіанті.
  // Без значення, поза набором чи на вимкненому варіанті зупинку лишаємо Base UI, інакше її не було б зовсім.
  const tabStop = options.find(
    (option) => option.value === props.value && !option.disabled,
  )?.value
  // Обгортка: у `Field` кожна дитина стає на всю ширину (`*:w-full`), а доріжка має лишатися за вмістом.
  return (
    <div
      data-slot="segmented-control"
      className={cn("flex min-w-0", className)}
    >
      <RadioGroup<Value | null>
        {...props}
        onValueChange={(value, eventDetails) => {
          if (value !== null) onValueChange?.(value, eventDetails)
        }}
        className={cn(
          "flex min-h-control max-w-full flex-wrap items-stretch gap-0.5 rounded-lg border border-transparent bg-muted p-0.5 aria-invalid:border-destructive data-readonly:border-dashed data-readonly:border-input",
          fullWidth ? "w-full" : "w-fit",
        )}
      >
        {options.map((option) => (
          <Radio.Root
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            aria-label={option.ariaLabel}
            data-slot="segmented-control-item"
            {...(tabStop !== undefined && {
              tabIndex: option.value === tabStop ? 0 : -1,
            })}
            className={cn(SEGMENT, fullWidth && "flex-1")}
          >
            {option.label}
          </Radio.Root>
        ))}
      </RadioGroup>
    </div>
  )
}

export { SegmentedControl, type SegmentedControlProps, type SegmentedOption }
