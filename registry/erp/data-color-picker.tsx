import * as React from "react"
import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"
import { CheckIcon } from "lucide-react"

import { dataColorFill } from "@/registry/erp/data-color"
import {
  DATA_COLORS,
  isDataColor,
  type DataColor,
} from "@/registry/lib/data-colors"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukDataColors } from "@/registry/lib/i18n-uk-data-colors"
import { cn } from "@/registry/lib/utils"

/**
 * Вибір кольору з набору кіта (ADR-0118): 10 кружечків радіогрупою, у даних — назва кольору (`DataColor`).
 *
 * - Одна зупинка Tab, стрілки між кольорами, `name` віддає назву формі. Назва групи обов'язкова, тип її вимагає:
 *   `aria-label` чи `aria-labelledby` (у `FormField` — `labelId`).
 * - Кожен кружечок названий для скрінрідера («Синій»); вибраний — галочка й кільце, а назва вибраного видно поруч.
 * - Стани: вимкнено, лише читання (пунктирна рамка, у порядку Tab), помилка (`aria-invalid`, червона рамка).
 * - Кружечок 24 px, на дотиковому екрані 32 px із проміжком, щоб зони натиску не налазили одна на одну.
 */

/** `<label for>` радіогрупу не називає, тож назва — лише `aria-label` чи `aria-labelledby`. */
type GroupName = { "aria-label": string } | { "aria-labelledby": string }

type DataColorPickerProps = Omit<
  RadioGroup.Props<DataColor | null>,
  "value" | "defaultValue" | "onValueChange" | "children" | "className"
> & {
  value?: DataColor | null
  defaultValue?: DataColor | null
  onValueChange?: (
    value: DataColor,
    eventDetails: RadioGroup.ChangeEventDetails,
  ) => void
  className?: string
} & GroupName

const SWATCH =
  "relative inline-flex size-6 items-center justify-center rounded-full outline-none pointer-coarse:size-8 pointer-coarse:touch-target focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background data-checked:ring-2 data-checked:ring-foreground data-checked:ring-offset-2 data-checked:ring-offset-background data-checked:focus-visible:ring-ring data-disabled:opacity-50 forced-colors:border"

function DataColorPicker({
  value,
  defaultValue = null,
  onValueChange,
  className,
  ...props
}: DataColorPickerProps) {
  const t = useErpUiT(ukDataColors)
  // Радіогрупа завжди керована звідси: `value`, що прийшов пізніше (запис завантажився), і підпис поруч не розходяться.
  const [uncontrolled, setUncontrolled] = React.useState(defaultValue)
  const current = value === undefined ? uncontrolled : value
  // Назва поза набором (старий запис кодом) — нічого не вибрано, а не сирий ключ перекладу поруч.
  const selected = isDataColor(current) ? current : null
  return (
    <div
      data-slot="data-color-picker"
      className={cn("flex flex-wrap items-center gap-x-3 gap-y-1", className)}
    >
      <RadioGroup<DataColor | null>
        {...props}
        value={selected}
        onValueChange={(next, eventDetails) => {
          if (next === null) return
          onValueChange?.(next, eventDetails)
          if (!eventDetails.isCanceled) setUncontrolled(next)
        }}
        className="flex flex-wrap items-center gap-2 rounded-lg border border-transparent p-1.5 aria-invalid:border-destructive data-readonly:border-dashed data-readonly:border-input pointer-coarse:gap-3"
      >
        {DATA_COLORS.map((color) => (
          <Radio.Root
            key={color}
            value={color}
            aria-label={t(`dataColors.${color}`)}
            data-color={color}
            // Base UI ставить зупинку Tab при монтуванні: колір, що прийшов пізніше, лишив би її на невибраному.
            {...(selected && { tabIndex: color === selected ? 0 : -1 })}
            className={cn(SWATCH, dataColorFill(color))}
          >
            <Radio.Indicator className="flex">
              <CheckIcon
                aria-hidden
                strokeWidth={3}
                className="size-3.5 text-background pointer-coarse:size-4"
              />
            </Radio.Indicator>
          </Radio.Root>
        ))}
      </RadioGroup>
      {selected ? (
        <span aria-hidden className="text-sm text-muted-foreground">
          {t(`dataColors.${selected}`)}
        </span>
      ) : null}
    </div>
  )
}

export { DataColorPicker, type DataColorPickerProps }
