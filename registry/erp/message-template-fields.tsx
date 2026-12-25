import * as React from "react"
import { useWatch, type UseFormReturn } from "react-hook-form"

import { EmailPreview } from "@/registry/erp/email-preview"
import { FormField } from "@/registry/erp/form-field"
import { LetterVariableMenu } from "@/registry/erp/letter-variable-menu"
import type { RecordFormItemProps } from "@/registry/erp/record-form"
import type { RichTextHandle } from "@/registry/erp/rich-text-editor"
import { RichTextField } from "@/registry/erp/rich-text-field"
import { useDebouncedValue } from "@/registry/hooks/use-debounced-value"
import { EMAIL_SUBJECT_MAX_LENGTH } from "@/registry/lib/email"
import type { EmailBrand } from "@/registry/lib/email-html"
import { useLanguage, type Language } from "@/registry/lib/i18n"
import {
  fillLetterBody,
  fillLetterText,
  letterTokenText,
  letterValuesOf,
} from "@/registry/lib/letter-variables"
import {
  groupsFor,
  type MessageTemplateScope,
} from "@/registry/lib/message-template-scope"
import { richTextFromPlain, type RichTextDoc } from "@/registry/lib/rich-text"
import { Button } from "@/registry/ui/button"
import { Input } from "@/registry/ui/input"

/** Поля форми шаблону зі змінними й приклад листа, частина `erp/message-template-form` (ADR-0128). */

export interface TemplateValues {
  name: string
  resource: string | null
  language: Language | null
  subject: string
  body: RichTextDoc
}

export type TemplateForm = UseFormReturn<TemplateValues>

/** Змінні для вибраних записів і мови: зміна ресурсу міняє і меню, і підсвічування. */
function useScopeGroups(
  form: TemplateForm,
  scopes: readonly MessageTemplateScope[],
) {
  const { language: uiLanguage } = useLanguage()
  const [resource, language] = useWatch({
    control: form.control,
    name: ["resource", "language"],
  })
  return React.useMemo(
    () => groupsFor(scopes, resource, language ?? uiLanguage),
    [scopes, resource, language, uiLanguage],
  )
}

export function SubjectField({
  form,
  scopes,
  label,
  description,
  className,
}: RecordFormItemProps & {
  form: TemplateForm
  scopes: readonly MessageTemplateScope[]
}) {
  const groups = useScopeGroups(form, scopes)
  const input = React.useRef<HTMLInputElement | null>(null)
  return (
    <FormField
      control={form.control}
      name="subject"
      label={label}
      description={description}
      className={className}
      render={({ field, control }) => (
        <div className="space-y-2">
          <Input
            {...control}
            {...field}
            ref={(node) => {
              field.ref(node)
              input.current = node
            }}
            autoComplete="off"
            maxLength={EMAIL_SUBJECT_MAX_LENGTH}
          />
          <LetterVariableMenu
            groups={groups ?? []}
            hint="token"
            onPick={({ key }) => {
              const node = input.current
              if (!node) return
              const start = node.selectionStart ?? node.value.length
              const end = node.selectionEnd ?? start
              node.setRangeText(letterTokenText(key), start, end, "end")
              field.onChange(node.value)
              node.focus()
            }}
          />
        </div>
      )}
    />
  )
}

export function BodyField({
  form,
  scopes,
  label,
  description,
  className,
}: RecordFormItemProps & {
  form: TemplateForm
  scopes: readonly MessageTemplateScope[]
}) {
  const groups = useScopeGroups(form, scopes)
  const editor = React.useRef<RichTextHandle | null>(null)
  const tokenLook = React.useCallback(
    (key: string) =>
      groups && !Object.hasOwn(letterValuesOf(groups), key)
        ? "missing"
        : "filled",
    [groups],
  )
  return (
    <FormField
      control={form.control}
      name="body"
      label={label}
      description={description}
      className={className}
      render={({ field, control, labelId }) => (
        <div className="space-y-2">
          <RichTextField
            {...control}
            aria-labelledby={labelId}
            mentions={false}
            tokenLook={tokenLook}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            ref={(node) => {
              field.ref(node)
              editor.current = node
            }}
          />
          <LetterVariableMenu
            groups={groups ?? []}
            hint="token"
            onPick={({ key }) => {
              editor.current?.insert?.(richTextFromPlain(letterTokenText(key)))
            }}
          />
        </div>
      )}
    />
  )
}

const PREVIEW_DELAY_MS = 400

/** Приклад листа зі значеннями-прикладами: сховано, доки не попросили, — форма й так довга. */
export function SampleLetter({
  form,
  scopes,
  brand,
  label,
  className,
}: Pick<RecordFormItemProps, "label" | "className"> & {
  form: TemplateForm
  scopes: readonly MessageTemplateScope[]
  brand: EmailBrand
}) {
  const id = React.useId()
  const [isShown, setIsShown] = React.useState(false)
  const { language: uiLanguage } = useLanguage()
  const groups = useScopeGroups(form, scopes)
  const [subject, body, language] = useWatch({
    control: form.control,
    name: ["subject", "body", "language"],
  })
  const content = React.useMemo(() => {
    const values = letterValuesOf(groups ?? [])
    return {
      language: language ?? uiLanguage,
      subject: fillLetterText(subject, values),
      body: fillLetterBody(body, values),
    }
  }, [groups, subject, body, language, uiLanguage])
  // Кадр листа вантажиться наново: на кожну літеру він блимав би.
  const settled = useDebouncedValue(content, PREVIEW_DELAY_MS)
  return (
    <div className={className}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-expanded={isShown}
        aria-controls={id}
        onClick={() => {
          setIsShown((shown) => !shown)
        }}
      >
        {label}
      </Button>
      <div id={id} className="mt-3 empty:hidden">
        {isShown ? <EmailPreview content={settled} brand={brand} /> : null}
      </div>
    </div>
  )
}
