import { useRef } from "react"

import { CompanyImages } from "@/components/erp/company-images"
import {
  CompanyPaletteSelect,
  OwnPaletteNote,
} from "@/components/erp/company-selects"
import { FormField } from "@/components/erp/form"
import { useErpUiT } from "@/lib/i18n"
import { ukCompany } from "@/lib/i18n-uk-company"

import type { SetupForm } from "./use-setup-form"

/** Крок «Логотип і палітра»: зображення зберігаються одразу, палітра — кнопкою «Далі». */
export function SetupBrandStep({
  form,
  showLogo,
}: {
  form: SetupForm
  showLogo: boolean
}) {
  const t = useErpUiT(ukCompany)
  const root = useRef<HTMLDivElement>(null)
  return (
    <div ref={root} className="space-y-6">
      {showLogo ? <CompanyImages /> : null}
      <FormField
        control={form.control}
        name="palette"
        label={t("companySettings.palette")}
        description={t("companySettings.paletteHint")}
        render={({ field, control }) => (
          <CompanyPaletteSelect
            id={control.id}
            value={field.value}
            describedBy={control["aria-describedby"]}
            onValueChange={field.onChange}
          />
        )}
      />
      <OwnPaletteNote
        finalFocus={() =>
          root.current?.querySelector<HTMLElement>('[role="combobox"]') ?? null
        }
      />
    </div>
  )
}
