import * as React from "react"
import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"
import { CheckIcon } from "lucide-react"

import {
  PALETTES,
  toPalette,
  type Palette,
} from "@/registry/lib/appearance-core"
import { useErpUiT } from "@/registry/lib/i18n"
import { cn } from "@/registry/lib/utils"

/**
 * Вибір палітри з п'яти палітр кіта (ADR-0121): плитки радіогрупою, у кожній — зразок основного кольору й назва.
 * Готовий розділ «Палітра проекту» зі збереженням — `erp/project-palette`; своя форма чи майстер беруть вибір окремо.
 *
 * - Нічого не застосовує й не зберігає: значення — назва палітри (`Palette`), далі вирішує проект.
 * - Одна зупинка Tab — на вибраній, стрілки між палітрами, `name` віддає назву формі. Назва групи обов'язкова, тип її вимагає:
 *   `aria-label` чи `aria-labelledby` (у `FormField` — `labelId`).
 * - Зразок — токен `--palette-<id>`: колір палітри видно за будь-якої ввімкненої, у світлій і темній темі. Вибрана —
 *   галочка в зразку, рамка й фон, а не лише колір.
 * - Стани: вимкнено, лише читання (пунктирна рамка, у порядку Tab), помилка (`aria-invalid`, червона рамка).
 */

/** `<label for>` радіогрупу не називає, тож назва — лише `aria-label` чи `aria-labelledby`. */
type GroupName = { "aria-label": string } | { "aria-labelledby": string }

type PalettePickerProps = Omit<
  RadioGroup.Props<Palette | null>,
  "value" | "defaultValue" | "onValueChange" | "children" | "className"
> & {
  /** `null` — нічого не вибрано. */
  value?: Palette | null
  defaultValue?: Palette | null
  onValueChange?: (
    value: Palette,
    eventDetails: RadioGroup.ChangeEventDetails,
  ) => void
  className?: string
} & GroupName

const SWATCH: Record<Palette, string> = {
  sapphire: "bg-palette-sapphire",
  graphite: "bg-palette-graphite",
  indigo: "bg-palette-indigo",
  teal: "bg-palette-teal",
  terracotta: "bg-palette-terracotta",
}

const TILE =
  "relative inline-flex min-h-touch items-center gap-2 rounded-md border border-input bg-card px-3 text-sm text-card-foreground outline-none select-none hover:not-data-checked:not-data-readonly:not-data-disabled:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background data-checked:border-primary data-checked:bg-accent data-checked:text-accent-foreground data-disabled:opacity-50 data-readonly:border-dashed group-aria-invalid/palette:border-destructive"

function PalettePicker({
  value,
  defaultValue = null,
  onValueChange,
  className,
  ...props
}: PalettePickerProps) {
  const t = useErpUiT()
  // Радіогрупа завжди керована звідси: `value`, що прийшов пізніше (налаштування завантажились), показується одразу.
  const [uncontrolled, setUncontrolled] = React.useState(defaultValue)
  const selected = toPalette(value === undefined ? uncontrolled : value)
  return (
    <RadioGroup<Palette | null>
      {...props}
      data-slot="palette-picker"
      value={selected}
      onValueChange={(next, eventDetails) => {
        if (next === null) return
        onValueChange?.(next, eventDetails)
        if (!eventDetails.isCanceled) setUncontrolled(next)
      }}
      className={cn("group/palette flex flex-wrap gap-2", className)}
    >
      {PALETTES.map((palette) => (
        <Radio.Root
          key={palette}
          value={palette}
          data-slot="palette-picker-item"
          // Base UI ставить зупинку Tab при монтуванні: палітра, що прийшла із сервера пізніше, лишила б її на невибраній.
          {...(selected && { tabIndex: palette === selected ? 0 : -1 })}
          className={TILE}
        >
          <span
            aria-hidden
            className={cn(
              "flex size-5 shrink-0 items-center justify-center rounded-full forced-colors:border",
              SWATCH[palette],
            )}
          >
            <Radio.Indicator className="flex">
              <CheckIcon
                strokeWidth={3}
                className="size-3.5 text-background forced-colors:text-current"
              />
            </Radio.Indicator>
          </span>
          {t(`palettes.${palette}`)}
        </Radio.Root>
      ))}
    </RadioGroup>
  )
}

export { PalettePicker, type PalettePickerProps }
