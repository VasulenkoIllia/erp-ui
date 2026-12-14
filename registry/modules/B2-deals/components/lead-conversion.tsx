import { useMemo, useState, type RefObject } from "react"
import { useWatch, type UseFormReturn } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"

import { useDateIssueText } from "@/components/erp/date-input"
import { FormField } from "@/components/erp/form"
import {
  RecordFormDialog,
  type RecordFormItem,
} from "@/components/erp/record-form"
import { RecordPicker } from "@/components/erp/record-picker"
import { Input } from "@/components/ui/input"
import { useRecordForm } from "@/hooks/use-record-form"
import { newImportRequestId } from "@/lib/imports"
import { recordOptionTexts } from "@/lib/record-label"

import {
  LEAD_CONVERSIONS,
  leadConversionSchema,
  type DealsClients,
  type Lead,
  type LeadConversion,
  type LeadConversionRequest,
} from "../contract"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"
import { useDealCurrency } from "./deal-values"
import {
  amountItem,
  dateItem,
  emptyToNull,
  selectItem,
  useTextSchemas,
} from "./form-parts"

/**
 * Конвертація ліда (ADR-0117): контакт — новий з імені, телефону й email ліда чи наявний; компанія — нова з назви
 * компанії ліда, наявна чи без неї; угода — з назвою, сумою й датою чи без угоди. `POST /leads/conversions` з
 * ключем `requestId`, одним на відкритий діалог: подвійне натискання чи повтор після загубленої відповіді другого
 * контакту не створює. Помилки сервера — біля полів (`contact.id` → «Наявний контакт»).
 */

type ConversionValues = {
  contactMode: "new" | "existing"
  contactId: string | null
  clientMode: "new" | "existing" | "none"
  clientId: string | null
  dealMode: "new" | "none"
  title: string
  amount: number | null
  closeDate: string
}

/** Поле форми для помилки сервера зі шляхом тіла запиту. */
const SERVER_FIELDS: Readonly<Record<string, keyof ConversionValues>> = {
  "contact.mode": "contactMode",
  "contact.id": "contactId",
  "client.mode": "clientMode",
  "client.id": "clientId",
  "deal.title": "title",
  "deal.amount": "amount",
  "deal.closeDate": "closeDate",
}

export interface LeadConversionDialogProps {
  readonly lead: Lead
  readonly onClose: () => void
  /** Конвертовано: картка перечитує лід, угоди й контакти. */
  readonly onConverted: (conversion: LeadConversion) => void
  /** Куди повернути фокус після закриття: кнопка «Конвертувати». */
  readonly finalFocus?: RefObject<HTMLElement | null>
}

function useConversionSchema() {
  const t = useDealsT()
  const text = useTextSchemas()
  const dateIssue = useDateIssueText()
  return useMemo(
    () =>
      z
        .object({
          contactMode: z.enum(["new", "existing"]),
          contactId: z.string().nullable(),
          clientMode: z.enum(["new", "existing", "none"]),
          clientId: z.string().nullable(),
          dealMode: z.enum(["new", "none"]),
          title: z.string(),
          amount: z.number().int().nonnegative().nullable(),
          closeDate: z.string().superRefine((value, ctx) => {
            const issue = value ? dateIssue(value) : null
            if (issue) ctx.addIssue({ code: "custom", message: issue })
          }),
        })
        .superRefine((values, ctx) => {
          const issue = (path: keyof ConversionValues, message: string) => {
            ctx.addIssue({ code: "custom", path: [path], message })
          }
          if (values.contactMode === "existing" && !values.contactId)
            issue("contactId", t("lead.conversion.contactRequired"))
          if (values.clientMode === "existing" && !values.clientId)
            issue("clientId", t("lead.conversion.clientRequired"))
          if (values.dealMode !== "new") return
          const title = text.required.safeParse(values.title)
          if (!title.success)
            issue("title", title.error.issues[0]?.message ?? "")
        }),
    [t, text, dateIssue],
  )
}

/** Що діалог фіксує на відкритті: ключ запиту й версію ліда, яку бачила людина (повтор — те саме тіло). */
interface ConversionOnce {
  readonly requestId: string
  readonly leadId: string
  readonly version: number
}

/** Тіло запиту з форми: наявний запис — `id`, угода — лише з «Створити угоду». */
function conversionRequest(
  values: ConversionValues,
  once: ConversionOnce,
): LeadConversionRequest {
  return {
    ...once,
    contact:
      values.contactMode === "existing" && values.contactId
        ? { mode: "existing", id: values.contactId }
        : { mode: "new" },
    client:
      values.clientMode === "existing" && values.clientId
        ? { mode: "existing", id: values.clientId }
        : values.clientMode === "new"
          ? { mode: "new" }
          : { mode: "none" },
    deal:
      values.dealMode === "new"
        ? {
            title: values.title.trim(),
            amount: values.amount,
            closeDate: emptyToNull(values.closeDate),
          }
        : null,
  }
}

/** Діалог змонтований, лише поки відкритий: `{converting ? <LeadConversionDialog … /> : null}`. */
export function LeadConversionDialog({
  lead,
  onClose,
  onConverted,
  finalFocus,
}: LeadConversionDialogProps) {
  const t = useDealsT()
  // Один ключ на відкритий діалог: повтор того самого запиту сервер не виконує вдруге (ADR-0111).
  // Версія — разом із ключем: лід, перечитаний тим часом, не робить повтор іншим тілом (409 `request_id_reused`).
  const [once] = useState((): ConversionOnce => ({
    requestId: newImportRequestId(),
    leadId: String(lead.id),
    version: lead.version,
  }))
  const schema = useConversionSchema()
  const [defaultValues] = useState((): ConversionValues => ({
    contactMode: "new",
    contactId: null,
    clientMode: lead.organizationName.trim() ? "new" : "none",
    clientId: null,
    dealMode: "new",
    title: lead.organizationName.trim() || lead.name,
    amount: null,
    closeDate: "",
  }))
  const state = useRecordForm<ConversionValues, LeadConversion>({
    resource: LEAD_CONVERSIONS,
    schema,
    defaultValues,
    recordSchema: leadConversionSchema,
    toPayload: (values) => conversionRequest(values, once),
    fieldOfServerError: (field) => SERVER_FIELDS[field] ?? field,
    serverErrorText: (field, code) =>
      field === "client.mode" && code === "invalid"
        ? t("lead.conversion.noOrganization")
        : undefined,
    toValues: () => defaultValues,
    onSaved: (conversion) => {
      toast.success(t("lead.conversion.done", { name: lead.name }))
      onConverted(conversion)
    },
  })
  const items = useConversionItems(state.form, lead)
  return (
    <RecordFormDialog
      onClose={onClose}
      title={t("lead.conversion.title")}
      description={t("lead.conversion.description")}
      submitLabel={t("lead.conversion.submit")}
      state={state}
      items={items}
      finalFocus={finalFocus}
    />
  )
}

/** Поля діалогу: спосіб і вибір контакту, компанії, угода з назвою, сумою й датою. */
function useConversionItems(
  form: UseFormReturn<ConversionValues>,
  lead: Lead,
): RecordFormItem[] {
  const t = useDealsT()
  const { clients, contacts } = useDealsModule()
  const currency = useDealCurrency()
  const [contactMode, clientMode, dealMode] = useWatch({
    control: form.control,
    name: ["contactMode", "clientMode", "dealMode"],
  })
  const label = (field: keyof ConversionValues) =>
    t(`lead.conversion.fields.${field}`)
  const organization = lead.organizationName.trim()
  return [
    selectItem(form.control, "contactMode", {
      label: label("contactMode"),
      items: [
        {
          value: "new",
          label: t("lead.conversion.contactModes.new", { name: lead.name }),
        },
        {
          value: "existing",
          label: t("lead.conversion.contactModes.existing"),
        },
      ],
    }),
    ...(contactMode === "existing"
      ? [pickerItem(form, "contactId", label("contactId"), contacts)]
      : []),
    selectItem(form.control, "clientMode", {
      label: label("clientMode"),
      items: [
        ...(organization
          ? [
              {
                value: "new",
                label: t("lead.conversion.clientModes.new", {
                  name: organization,
                }),
              },
            ]
          : []),
        { value: "existing", label: t("lead.conversion.clientModes.existing") },
        { value: "none", label: t("lead.conversion.clientModes.none") },
      ],
    }),
    ...(clientMode === "existing"
      ? [pickerItem(form, "clientId", label("clientId"), clients)]
      : []),
    selectItem(form.control, "dealMode", {
      label: label("dealMode"),
      items: [
        { value: "new", label: t("lead.conversion.dealModes.new") },
        { value: "none", label: t("lead.conversion.dealModes.none") },
      ],
    }),
    ...(dealMode === "new"
      ? [
          {
            id: "title",
            label: label("title"),
            wide: true,
            render: (props) => (
              <FormField
                {...props}
                control={form.control}
                name="title"
                render={({ field, control: aria }) => (
                  <Input {...field} {...aria} />
                )}
              />
            ),
          } satisfies RecordFormItem,
          amountItem(form.control, "amount", {
            label: label("amount"),
            currency,
          }),
          dateItem(form.control, "closeDate", label("closeDate")),
        ]
      : []),
  ]
}

/** Вибір наявного контакту чи клієнта з пошуком на сервері: ресурс і поля — з опцій фабрики. */
function pickerItem(
  form: UseFormReturn<ConversionValues>,
  name: "contactId" | "clientId",
  label: string,
  source: DealsClients,
): RecordFormItem {
  return {
    id: name,
    label,
    wide: true,
    render: (props) => (
      <FormField
        {...props}
        control={form.control}
        name={name}
        render={({ field, control: aria }) => (
          <RecordPicker
            {...aria}
            ref={field.ref}
            resource={source.resource}
            label={label}
            value={field.value}
            onValueChange={(id) => {
              field.onChange(id)
            }}
            onBlur={field.onBlur}
            {...recordOptionTexts(source.labelField, source.descriptionField)}
            required
          />
        )}
      />
    ),
  }
}
