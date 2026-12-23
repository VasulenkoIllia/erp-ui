import { useCallback, useMemo, type RefObject } from "react"
import type { UseFormReturn } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"

import {
  useExtensionForm,
  type ExtensionFormApi,
} from "@/components/erp/extension-field-input"
import { FormField } from "@/components/erp/form"
import { FormSelect } from "@/components/erp/form-select"
import { PhoneInput } from "@/components/erp/phone-input"
import {
  RecordFormDialog,
  type RecordFormItem,
} from "@/components/erp/record-form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useRecordForm } from "@/hooks/use-record-form"
import { applyKeyedChanges } from "@/lib/extensions"
import { useErpUiT } from "@/lib/i18n"
import { ukRecords } from "@/lib/i18n-uk-records"
import { formatPhone, validatePhone } from "@/lib/phone"

import {
  DEFAULT_LEAD_STATUS,
  LEADS,
  leadSchemaFor,
  type Lead,
} from "../contract"
import type { LeadFormFieldId } from "../extension"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"
import {
  changedValues,
  emptyToNull,
  statusItem,
  useOptionalItems,
  useRecordFormFields,
  useTextSchemas,
} from "./form-parts"
import { useLeadSources, useLeadStatuses } from "./statuses"

/**
 * Форма ліда в діалозі (ADR-0026, ADR-0116): створення зі списку, зміна з картки. Поля модуля — ім'я, компанія,
 * телефон (E.164), email, джерело, стан, нотатки, відповідальний; поля розширення — з `form` розширення проекту.
 */

type LeadFormValues = {
  name: string
  organizationName: string
  phone: string
  email: string
  source: string | null
  status: string
  description: string
} & Record<string, unknown>

const MODULE_FIELDS = [
  "name",
  "organizationName",
  "phone",
  "email",
  "source",
  "status",
  "description",
] as const satisfies readonly LeadFormFieldId[]

/** Ім'я обов'язкове в контракті: розширення його не ховає. */
const LOCKED_FIELDS: readonly LeadFormFieldId[] = ["name"]

function useLeadSchema(shape: ExtensionFormApi<LeadFormFieldId>["shape"]) {
  const text = useTextSchemas()
  const kitT = useErpUiT()
  return useMemo(
    () =>
      z.object({
        name: text.required,
        organizationName: text.optional,
        phone: z.string().superRefine((phone, ctx) => {
          const issue = phone ? validatePhone(phone) : null
          if (issue)
            ctx.addIssue({
              code: "custom",
              message: kitT(`validation.phone.${issue}`),
            })
        }),
        email: z
          .string()
          .trim()
          .refine(
            (email) => !email || z.email().safeParse(email).success,
            kitT("validation.email"),
          ),
        source: z.string().nullable(),
        status: z.string(),
        description: text.description,
        ...shape,
      }),
    [text, kitT, shape],
  )
}

function useLeadFormValues(ext: ExtensionFormApi<LeadFormFieldId>) {
  const toValues = useCallback(
    (lead: Lead): LeadFormValues => ({
      name: lead.name,
      organizationName: lead.organizationName,
      phone: lead.phone,
      email: lead.email,
      source: lead.source,
      status: lead.status,
      description: lead.description,
      ...ext.values(lead),
    }),
    [ext],
  )
  const emptyValues = (): LeadFormValues => ({
    name: "",
    organizationName: "",
    phone: "",
    email: "",
    source: null,
    status: DEFAULT_LEAD_STATUS,
    description: "",
    ...ext.values(),
  })
  return { toValues, emptyValues }
}

/** Поле тексту одним рядком: ім'я, компанія, email. */
function textItem(
  form: UseFormReturn<LeadFormValues>,
  id: "name" | "organizationName" | "email",
  label: string,
): RecordFormItem & { id: LeadFormFieldId } {
  // Дані клієнта, а не свої: браузер не підставляє пошту чи ім'я того, хто заповнює форму.
  const email =
    id === "email" ? ({ type: "email", inputMode: "email" } as const) : {}
  return {
    id,
    label,
    wide: id === "name",
    render: (props) => (
      <FormField
        {...props}
        control={form.control}
        name={id}
        render={({ field, control: aria }) => (
          <Input {...field} {...aria} {...email} autoComplete="off" />
        )}
      />
    ),
  }
}

/** Поля модуля в порядку форми: ім'я, компанія, телефон, email, джерело, стан, нотатки. */
function useLeadItems(form: UseFormReturn<LeadFormValues>) {
  const t = useDealsT()
  const statuses = useLeadStatuses()
  const sources = useLeadSources()
  const sourceItems = useOptionalItems(sources.options)
  const label = (field: Exclude<LeadFormFieldId, "responsibleId">) =>
    t(`lead.form.fields.${field}`)
  const items: (RecordFormItem & { id: LeadFormFieldId })[] = [
    textItem(form, "name", label("name")),
    textItem(form, "organizationName", label("organizationName")),
    {
      id: "phone",
      label: label("phone"),
      text: (value) => (typeof value === "string" ? formatPhone(value) : null),
      render: (props) => (
        <FormField
          {...props}
          control={form.control}
          name="phone"
          render={({ field, control: aria }) => (
            <PhoneInput
              {...aria}
              autoComplete="off"
              ref={field.ref}
              name={field.name}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
      ),
    },
    textItem(form, "email", label("email")),
    {
      id: "source",
      label: label("source"),
      text: (value) =>
        typeof value === "string"
          ? (sources.byId.get(value)?.label ?? value)
          : null,
      render: (props) => (
        <FormField
          {...props}
          control={form.control}
          name="source"
          render={({ field, control: aria }) => (
            <FormSelect
              {...aria}
              ref={field.ref}
              items={sourceItems}
              value={field.value}
              missingLabel={sources.byId.get(field.value ?? "")?.label}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
      ),
    },
    { ...statusItem(form.control, statuses, label("status")), id: "status" },
    {
      id: "description",
      label: label("description"),
      wide: true,
      render: (props) => (
        <FormField
          {...props}
          control={form.control}
          name="description"
          render={({ field, control: aria }) => (
            <Textarea {...field} {...aria} rows={4} />
          )}
        />
      ),
    },
  ]
  return items
}

export interface LeadFormDialogProps {
  /** Лід для зміни; без нього — створення. */
  readonly lead?: Lead
  readonly onClose: () => void
  readonly onSaved: (lead: Lead) => void
  /** Куди повернути фокус після закриття: кнопка, що відкрила форму. */
  readonly finalFocus?: RefObject<HTMLElement | null>
}

/** Діалог змонтований, лише поки відкритий: `{editing ? <LeadFormDialog … /> : null}`. */
export function LeadFormDialog({
  lead,
  onClose,
  onSaved,
  finalFocus,
}: LeadFormDialogProps) {
  const t = useDealsT()
  const kitT = useErpUiT(ukRecords)
  const { extension } = useDealsModule()
  const recordFields = useRecordFormFields(
    extension.leads?.fields,
    extension.leads?.form,
    { resource: LEADS, isNew: !lead, responsibleAfter: "description" },
  )
  const ext = useExtensionForm(recordFields.fields, recordFields.changes)
  const schema = useLeadSchema(ext.shape)
  const recordSchema = useMemo(
    () => leadSchemaFor(extension.leads),
    [extension.leads],
  )
  const { toValues, emptyValues } = useLeadFormValues(ext)
  const state = useRecordForm<LeadFormValues, Lead>({
    resource: LEADS,
    record: lead,
    schema,
    defaultValues: lead ? toValues(lead) : emptyValues(),
    recordSchema,
    toPayload: (values, keys) => ({
      ...changedValues(values, MODULE_FIELDS, keys, { source: emptyToNull }),
      ...ext.payload(values, keys),
    }),
    toValues,
    onSaved: (saved) => {
      toast.success(
        t(lead ? "lead.form.saved" : "lead.form.created", {
          name: saved.name,
        }),
      )
      onSaved(saved)
    },
    onUnchanged: onClose,
  })
  const moduleItems = useLeadItems(state.form)
  return (
    <RecordFormDialog
      onClose={onClose}
      title={t(lead ? "lead.form.editTitle" : "lead.form.createTitle")}
      description={lead?.name}
      submitLabel={kitT(lead ? "recordForm.save" : "recordForm.create")}
      state={state}
      items={applyKeyedChanges(moduleItems, ext.items(state.form.control), {
        locked: LOCKED_FIELDS,
      })}
      finalFocus={finalFocus}
    />
  )
}
