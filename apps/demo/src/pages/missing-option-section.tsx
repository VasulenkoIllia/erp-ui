import { useId, useState } from "react"

import { FormSelect } from "@/registry/erp/form-select"
import { Field, FieldLabel } from "@/registry/ui/field"
import { Switch } from "@/registry/ui/switch"
import { useDemoTranslation } from "@/i18n"
import { ukFormsPage } from "@/i18n/pages"

import { Section } from "./Section"

const SOURCES = ["site", "ads", "fair"] as const
type Source = (typeof SOURCES)[number]

/** Вибраний варіант зник із довідника, поки форма відкрита (erp/form-select, ADR-0124). */
export function MissingOptionSection() {
  const { t } = useDemoTranslation([ukFormsPage], {
    keyPrefix: "formsPage.missing",
  })
  const id = useId()
  const [source, setSource] = useState<Source>("site")
  const [isDisabled, setIsDisabled] = useState(false)
  const items = SOURCES.filter((key) => !isDisabled || key !== "ads").map(
    (value) => ({ value, label: t(`sources.${value}`) }),
  )
  return (
    <Section title={t("title")} description={t("description")}>
      <Field className="max-w-xs">
        <FieldLabel htmlFor={`${id}-source`}>{t("label")}</FieldLabel>
        <FormSelect
          id={`${id}-source`}
          placeholder={t("placeholder")}
          items={items}
          value={source}
          onValueChange={setSource}
        />
      </Field>
      <Field orientation="horizontal">
        <Switch
          id={`${id}-disable`}
          checked={isDisabled}
          onCheckedChange={setIsDisabled}
        />
        <FieldLabel htmlFor={`${id}-disable`}>{t("disable")}</FieldLabel>
      </Field>
      <p className="text-sm text-muted-foreground" data-testid="saved-source">
        {t("saved", { value: source })}
      </p>
    </Section>
  )
}
