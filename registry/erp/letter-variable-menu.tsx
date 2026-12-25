import * as React from "react"
import { BracesIcon } from "lucide-react"

import { InsertMenu } from "@/registry/erp/insert-menu"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukEmail } from "@/registry/lib/i18n-uk-email"
import {
  letterTokenText,
  type LetterVariable,
  type LetterVariableGroup,
} from "@/registry/lib/letter-variables"
import { Button } from "@/registry/ui/button"
import { Field, FieldLabel } from "@/registry/ui/field"
import { Input } from "@/registry/ui/input"
import { Textarea } from "@/registry/ui/textarea"

/**
 * Змінні листа (UI12, ADR-0128): меню «Вставити змінну» і перелік порожніх місць із полем для кожного. Частина
 * `erp/email-composer` і форми шаблону.
 */
const variableIn = (
  groups: readonly LetterVariableGroup[],
  key: string,
): LetterVariable | undefined =>
  groups
    .flatMap(({ variables }) => variables)
    .find((variable) => variable.key === key)

/** Під назвою — значення, яке стане в лист; у шаблоні — сама мітка. */
export function LetterVariableMenu({
  groups,
  hint,
  onPick,
}: {
  groups: readonly LetterVariableGroup[]
  hint: "value" | "token"
  onPick: (variable: LetterVariable) => void
}) {
  const t = useErpUiT(ukEmail)
  if (!groups.some(({ variables }) => variables.length)) return null
  return (
    <InsertMenu
      label={t("letterVariables.insert")}
      icon={<BracesIcon aria-hidden />}
      searchLabel={t("letterVariables.search")}
      notFoundText={t("letterVariables.notFound")}
      groups={groups.map(({ id, label, variables }) => ({
        id,
        label,
        items: variables.map((variable) => ({
          id: variable.key,
          label: variable.label,
          hint:
            hint === "token"
              ? letterTokenText(variable.key)
              : variable.value.trim() || t("letterVariables.blank"),
        })),
      }))}
      onPick={(key) => {
        const variable = variableIn(groups, key)
        if (variable) onPick(variable)
      }}
    />
  )
}

function MissingVariable({
  name,
  isMultiline,
  onFill,
}: {
  name: string
  isMultiline?: boolean
  onFill: (value: string) => void
}) {
  const t = useErpUiT(ukEmail)
  const id = React.useId()
  const [value, setValue] = React.useState("")
  const fill = () => {
    if (value.trim()) onFill(value)
    else document.getElementById(id)?.focus()
  }
  const Control = isMultiline ? Textarea : Input
  return (
    <Field>
      <FieldLabel htmlFor={id}>{name}</FieldLabel>
      <div className="flex items-start gap-2">
        <Control
          id={id}
          value={value}
          autoComplete="off"
          className="min-w-0 flex-1 bg-background"
          onChange={(
            event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
          ) => {
            setValue(event.target.value)
          }}
          onKeyDown={(event: React.KeyboardEvent) => {
            // Enter підставляє значення, а не надсилає лист; у довгому полі це новий рядок.
            if (event.key !== "Enter" || isMultiline) return
            event.preventDefault()
            fill()
          }}
        />
        <Button
          type="button"
          variant="outline"
          aria-label={t("letterVariables.fillFor", { name })}
          onClick={fill}
        >
          {t("letterVariables.fill")}
        </Button>
      </div>
    </Field>
  )
}

/**
 * Порожні місця листа: мітки, для яких немає значення. Поле зникає разом із міткою, тож фокус іде до наступного
 * порожнього місця, а після останнього — туди, куди веде `onComplete` (WCAG 2.4.3).
 */
export function MissingVariables({
  tokenKeys,
  groups,
  onFill,
  onComplete,
}: {
  tokenKeys: readonly string[]
  groups: readonly LetterVariableGroup[]
  onFill: (key: string, value: string) => void
  onComplete: () => void
}) {
  const t = useErpUiT(ukEmail)
  const titleId = React.useId()
  const list = React.useRef<HTMLDivElement>(null)
  const focusAfter = React.useRef<number | null>(null)
  React.useEffect(() => {
    const index = focusAfter.current
    if (index === null) return
    focusAfter.current = null
    const fields =
      list.current?.querySelectorAll<HTMLElement>("input, textarea")
    const next = fields?.[Math.min(index, fields.length - 1)]
    if (next) next.focus()
    else onComplete()
  }, [tokenKeys, onComplete])
  if (!tokenKeys.length) return null
  return (
    <section
      ref={list}
      aria-labelledby={titleId}
      data-slot="missing-variables"
      className="space-y-3 rounded-lg border border-warning bg-warning-soft/40 p-3"
    >
      <div className="space-y-1">
        <h3 id={titleId} className="text-sm font-medium">
          {t("letterVariables.missingTitle")}
        </h3>
        <p className="text-sm text-muted-foreground">
          {t("letterVariables.missingDescription")}
        </p>
      </div>
      {tokenKeys.map((key, index) => {
        const variable = variableIn(groups, key)
        return (
          <MissingVariable
            key={key}
            name={
              variable?.label ??
              t("letterVariables.unknown", { token: letterTokenText(key) })
            }
            isMultiline={variable?.isMultiline}
            onFill={(value) => {
              focusAfter.current = index
              onFill(key, value)
            }}
          />
        )
      })}
    </section>
  )
}
