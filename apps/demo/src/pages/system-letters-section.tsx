import { useId, useMemo, useState } from "react"

import { EmailPreview } from "@/registry/erp/email-preview"
import { PALETTES, type Palette } from "@/registry/lib/appearance"
import type { EmailBrand } from "@/registry/lib/email-html"
import {
  SYSTEM_LETTER_KINDS,
  systemLetter,
  type SystemLetterKind,
} from "@/registry/lib/email-letters"
import { LANGUAGES, useErpUiT, useLanguage } from "@/registry/lib/i18n"
import { LANGUAGE_NAMES } from "@/registry/lib/language-names"
import { Label } from "@/registry/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/registry/ui/select"
import { useDemoTranslation } from "@/i18n"
import { ukEmailPage } from "@/i18n/pages"

import { SAMPLE_LETTERS } from "./email-model"
import { Section } from "./Section"

function Choice<Value extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: Value
  onChange: (value: Value) => void
  options: readonly { value: Value; label: string }[]
}) {
  const id = useId()
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select
        items={options}
        value={value}
        onValueChange={(next) => {
          if (next !== null) onChange(next)
        }}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** Службові листи (PF08, ADR-0128): кожен вид, мова отримувача й палітра компанії. */
export function SystemLettersSection({ brand }: { brand: EmailBrand }) {
  const { t } = useDemoTranslation([ukEmailPage], { keyPrefix: "emailPage" })
  const kitT = useErpUiT()
  const ui = useLanguage()
  const [kind, setKind] = useState<SystemLetterKind>("invite")
  const [language, setLanguage] = useState(ui.language)
  const [palette, setPalette] = useState<Palette>(brand.palette ?? "sapphire")
  const content = useMemo(
    () => systemLetter(SAMPLE_LETTERS[kind], language),
    [kind, language],
  )
  const look = useMemo(() => ({ ...brand, palette }), [brand, palette])
  return (
    <Section title={t("brandTitle")} description={t("brandDescription")}>
      <div data-testid="system-letters" className="@container space-y-4">
        <div className="grid gap-4 @lg:grid-cols-3">
          <Choice
            label={t("letterLabel")}
            value={kind}
            onChange={setKind}
            options={SYSTEM_LETTER_KINDS.map((value) => ({
              value,
              label: t(`letters.${value}`),
            }))}
          />
          <Choice
            label={t("languageLabel")}
            value={language}
            onChange={setLanguage}
            options={LANGUAGES.map((value) => ({
              value,
              label: LANGUAGE_NAMES[value],
            }))}
          />
          <Choice
            label={t("paletteLabel")}
            value={palette}
            onChange={setPalette}
            options={PALETTES.map((value) => ({
              value,
              label: kitT(`palettes.${value}`),
            }))}
          />
        </div>
        <EmailPreview content={content} brand={look} />
      </div>
    </Section>
  )
}
