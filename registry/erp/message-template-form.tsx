import * as React from "react"
import { toast } from "sonner"
import { z } from "zod"

import { FormField } from "@/registry/erp/form-field"
import { FormSelect } from "@/registry/erp/form-select"
import {
  BodyField,
  SampleLetter,
  SubjectField,
  type TemplateValues,
} from "@/registry/erp/message-template-fields"
import {
  RecordFormDialog,
  type RecordFormItem,
  type RecordFormItemProps,
} from "@/registry/erp/record-form"
import { useRecordForm } from "@/registry/hooks/use-record-form"
import type { EmailBrand } from "@/registry/lib/email-html"
import { useErpUiT, useLanguage } from "@/registry/lib/i18n"
import { LANGUAGES } from "@/registry/lib/i18n-core"
import { ukEmail } from "@/registry/lib/i18n-uk-email"
import { LANGUAGE_NAMES } from "@/registry/lib/language-names"
import {
  letterTokenKeys,
  letterTokensIn,
  letterTokenText,
  letterValuesOf,
} from "@/registry/lib/letter-variables"
import {
  groupsFor,
  type MessageTemplateScope,
} from "@/registry/lib/message-template-scope"
import {
  MESSAGE_TEMPLATE_NAME_MAX_LENGTH,
  MESSAGE_TEMPLATES,
  messageTemplateSchema,
  type MessageTemplate,
  type MessageTemplateKind,
} from "@/registry/lib/message-templates"
import {
  EMPTY_RICH_TEXT,
  isRichTextEmpty,
  richTextToPlain,
  type RichTextDoc,
} from "@/registry/lib/rich-text"
import { Input } from "@/registry/ui/input"

/**
 * Форма шаблону листа чи готової відповіді (UI12, ADR-0128), частина `erp/message-template-settings`: назва, для яких
 * записів, мова, тема, текст зі змінними на місці курсора й приклад листа. Мітки, якої для цих записів немає,
 * форма не зберігає: у листі вона завжди лишалася б порожньою.
 */
const toValues = ({
  name,
  resource,
  language,
  subject,
  body,
}: MessageTemplate): TemplateValues => ({
  name,
  resource,
  language,
  subject,
  body,
})

const EMPTY_VALUES: TemplateValues = {
  name: "",
  resource: null,
  language: null,
  subject: "",
  body: { ...EMPTY_RICH_TEXT },
}

function useTemplateSchema(
  kind: MessageTemplateKind,
  scopes: readonly MessageTemplateScope[],
) {
  const t = useErpUiT(ukEmail)
  const { language: uiLanguage } = useLanguage()
  return React.useMemo(
    () =>
      z
        .object({
          name: z
            .string()
            .trim()
            .min(1, t("messageTemplates.errors.name"))
            .max(
              MESSAGE_TEMPLATE_NAME_MAX_LENGTH,
              t("messageTemplates.errors.nameTooLong", {
                max: MESSAGE_TEMPLATE_NAME_MAX_LENGTH,
              }),
            ),
          resource: z.string().nullable(),
          language: z.enum(LANGUAGES).nullable(),
          subject: z.string(),
          body: z.custom<RichTextDoc>(),
        })
        .superRefine(({ resource, language, subject, body }, context) => {
          const issue = (path: keyof TemplateValues, message: string) => {
            context.addIssue({ code: "custom", path: [path], message })
          }
          const groups = groupsFor(scopes, resource, language ?? uiLanguage)
          const known = groups ? letterValuesOf(groups) : null
          const unknownOf = (keys: readonly string[]) =>
            keys.find((key) => known && !Object.hasOwn(known, key))
          const unknownText = (key: string) =>
            t("messageTemplates.errors.unknownVariable", {
              token: letterTokenText(key),
            })
          const inSubject = unknownOf(
            letterTokensIn(subject).map(({ key }) => key),
          )
          const inBody = unknownOf(letterTokenKeys("", body))
          if (kind === "email" && !subject.trim())
            issue("subject", t("emailComposer.errors.subject"))
          else if (inSubject) issue("subject", unknownText(inSubject))
          if (isRichTextEmpty(body))
            issue("body", t("messageTemplates.errors.body"))
          else if (inBody) issue("body", unknownText(inBody))
        }),
    [t, kind, scopes, uiLanguage],
  )
}

export function MessageTemplateForm({
  kind,
  template,
  scopes,
  brand,
  onClose,
}: {
  kind: MessageTemplateKind
  /** Без нього — новий шаблон. */
  template?: MessageTemplate
  scopes: readonly MessageTemplateScope[]
  brand?: EmailBrand
  onClose: () => void
}) {
  const t = useErpUiT(ukEmail)
  const state = useRecordForm<TemplateValues, MessageTemplate>({
    resource: MESSAGE_TEMPLATES,
    record: template,
    schema: useTemplateSchema(kind, scopes),
    defaultValues: template ? toValues(template) : EMPTY_VALUES,
    recordSchema: messageTemplateSchema,
    toPayload: (values, keys, target) => ({
      ...(target ? {} : { kind }),
      ...Object.fromEntries(
        Object.entries(values).filter(([key]) =>
          (keys as readonly string[]).includes(key),
        ),
      ),
    }),
    toValues,
    onSaved: () => {
      toast.success(t("messageTemplates.saved"))
      onClose()
    },
    onUnchanged: onClose,
  })
  const { form } = state
  const resources = scopes.map(({ resource, label }) => ({
    value: resource,
    label,
  }))
  const languages = [
    { value: null, label: t("messageTemplates.anyLanguage") },
    ...LANGUAGES.map((value) => ({ value, label: LANGUAGE_NAMES[value] })),
  ]
  /** Інші записи — інші змінні: вже написане перевіряємо ще раз. */
  const recheck = () => {
    const { subject, body } = form.getValues()
    if (subject) void form.trigger("subject")
    if (!isRichTextEmpty(body)) void form.trigger("body")
  }
  const items: RecordFormItem[] = [
    {
      id: "name",
      label: t("messageTemplates.name"),
      description: t("messageTemplates.nameHint"),
      wide: true,
      render: (props) => (
        <FormField
          {...props}
          control={form.control}
          name="name"
          render={({ field, control }) => (
            <Input
              {...control}
              {...field}
              autoComplete="off"
              maxLength={MESSAGE_TEMPLATE_NAME_MAX_LENGTH}
            />
          )}
        />
      ),
    },
    {
      id: "resource",
      label: t("messageTemplates.resource"),
      text: (value) =>
        resources.find((item) => item.value === value)?.label ??
        (value as string | null),
      render: (props) => (
        <FormField
          {...props}
          control={form.control}
          name="resource"
          render={({ field, control }) => (
            <FormSelect
              {...control}
              ref={field.ref}
              items={resources}
              value={field.value}
              placeholder={t("messageTemplates.anyResource")}
              onValueChange={(value) => {
                field.onChange(value)
                recheck()
              }}
              onBlur={field.onBlur}
            />
          )}
        />
      ),
    },
    {
      id: "language",
      label: t("messageTemplates.language"),
      text: (value) =>
        languages.find((item) => item.value === value)?.label ?? null,
      render: (props) => (
        <FormField
          {...props}
          control={form.control}
          name="language"
          render={({ field, control }) => (
            <FormSelect
              {...control}
              ref={field.ref}
              items={languages}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
      ),
    },
    ...(kind === "email"
      ? [
          {
            id: "subject",
            label: t("messageTemplates.subject"),
            wide: true,
            render: (props: RecordFormItemProps) => (
              <SubjectField {...props} form={form} scopes={scopes} />
            ),
          },
        ]
      : []),
    {
      id: "body",
      label: t("messageTemplates.body"),
      description: t("messageTemplates.bodyHint"),
      wide: true,
      text: (value) => richTextToPlain(value),
      render: (props) => <BodyField {...props} form={form} scopes={scopes} />,
    },
    ...(brand && kind === "email"
      ? [
          {
            id: "preview",
            label: t("messageTemplates.preview"),
            wide: true,
            render: (props: RecordFormItemProps) => (
              <SampleLetter
                label={props.label}
                className={props.className}
                form={form}
                scopes={scopes}
                brand={brand}
              />
            ),
          },
        ]
      : []),
  ]
  return (
    <RecordFormDialog
      title={
        template
          ? t(`messageTemplates.edit.${kind}`)
          : t(`messageTemplates.create.${kind}`)
      }
      submitLabel={t("messageTemplates.save")}
      state={state}
      items={items}
      onClose={onClose}
    />
  )
}
