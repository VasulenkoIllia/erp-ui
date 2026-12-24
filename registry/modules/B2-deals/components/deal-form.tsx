import { useCallback, useMemo, useState, type RefObject } from "react"
import type { UseFormReturn } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"

import { useDateIssueText } from "@/components/erp/date-input"
import {
  useExtensionForm,
  type ExtensionFormApi,
} from "@/components/erp/extension-field-input"
import { FormField } from "@/components/erp/form"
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

import {
  DEALS,
  DEFAULT_DEAL_STATUS,
  dealSchemaFor,
  LOST_COMMENT_MAX_LENGTH,
  LOST_DEAL_STATUS,
  type Deal,
} from "../contract"
import type { DealFormFieldId } from "../extension"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"
import { useDealCurrency } from "./deal-values"
import { lostItems, useLostFields, type LostFields } from "./deal-form-lost"
import {
  amountItem,
  changedValues,
  dateItem,
  emptyToNull,
  statusItem,
  useRecordFormFields,
  useTextSchemas,
} from "./form-parts"
import { useDealStatuses } from "./statuses"

/**
 * Форма угоди в діалозі (ADR-0026, ADR-0116): створення зі списку, зміна з картки. Поля модуля — назва, клієнт
 * (вибір із пошуком на сервері), стадія, сума у валюті компанії, очікуване закриття, опис, відповідальний; поля
 * розширення — з `form` розширення проекту. Конфлікт 409 — порівняння змінених полів. Стадія «Програно» показує
 * причину програшу й коментар (ADR-0117): без причини форма не відправляється.
 */

export type DealFormValues = {
  title: string
  status: string
  amount: number | null
  closeDate: string
  lostReasonId: string | null
  lostComment: string
  description: string
} & Record<string, unknown>

/** Поля модуля, що йдуть у запит самі; клієнт і відповідальний — поля-записи (`ext.payload`). */
const MODULE_FIELDS = [
  "title",
  "status",
  "amount",
  "closeDate",
  "lostReasonId",
  "lostComment",
  "description",
] as const satisfies readonly DealFormFieldId[]

/** Причина й коментар ідуть у запит лише зі стадією «Програно»: з іншою сервер їх очищує. */
const LOST_FIELDS: readonly string[] = ["lostReasonId", "lostComment"]

/** Назва обов'язкова в контракті: розширення її не ховає. */
const LOCKED_FIELDS: readonly DealFormFieldId[] = ["title"]

function useDealSchema(
  shape: ExtensionFormApi<DealFormFieldId>["shape"],
  /** Вибрана причина програшу вимагає коментаря: схема змінюється з нею, форма бере новий резолвер. */
  isCommentRequired: boolean,
) {
  const t = useDealsT()
  const text = useTextSchemas()
  const dateIssue = useDateIssueText()
  return useMemo(
    () =>
      z
        .object({
          title: text.required,
          status: z.string(),
          amount: z.number().int().nonnegative().nullable(),
          closeDate: z.string().superRefine((value, ctx) => {
            const issue = value ? dateIssue(value) : null
            if (issue) ctx.addIssue({ code: "custom", message: issue })
          }),
          lostReasonId: z.string().nullable(),
          lostComment: z
            .string()
            .max(
              LOST_COMMENT_MAX_LENGTH,
              t("form.tooLong", { max: String(LOST_COMMENT_MAX_LENGTH) }),
            ),
          description: text.description,
          ...shape,
        })
        .superRefine((values, ctx) => {
          if (values.status !== LOST_DEAL_STATUS) return
          if (!values.lostReasonId)
            ctx.addIssue({
              code: "custom",
              path: ["lostReasonId"],
              message: t("lost.reasonRequired"),
            })
          else if (isCommentRequired && !values.lostComment.trim())
            ctx.addIssue({
              code: "custom",
              path: ["lostComment"],
              message: t("lost.commentRequired"),
            })
        }),
    [t, text, dateIssue, shape, isCommentRequired],
  )
}

function useDealFormValues(ext: ExtensionFormApi<DealFormFieldId>) {
  const toValues = useCallback(
    (deal: Deal): DealFormValues => ({
      title: deal.title,
      status: deal.status,
      amount: deal.amount,
      closeDate: deal.closeDate ?? "",
      lostReasonId: deal.lostReasonId,
      lostComment: deal.lostComment,
      description: deal.description,
      ...ext.values(deal),
    }),
    [ext],
  )
  const emptyValues = (): DealFormValues => ({
    title: "",
    status: DEFAULT_DEAL_STATUS,
    amount: null,
    closeDate: "",
    lostReasonId: null,
    lostComment: "",
    description: "",
    ...ext.values(),
  })
  return { toValues, emptyValues }
}

/** Поля модуля в порядку форми: назва, стадія, причина програшу (лише в «Програно»), сума, закриття, опис. */
function useDealItems(form: UseFormReturn<DealFormValues>, lost: LostFields) {
  const t = useDealsT()
  const statuses = useDealStatuses()
  const currency = useDealCurrency()
  const label = (field: Exclude<DealFormFieldId, "responsibleId">) =>
    t(`deal.form.fields.${field}`)
  const items: (RecordFormItem & { id: DealFormFieldId })[] = [
    {
      id: "title",
      label: label("title"),
      wide: true,
      render: (props) => (
        <FormField
          {...props}
          control={form.control}
          name="title"
          render={({ field, control: aria }) => <Input {...field} {...aria} />}
        />
      ),
    },
    { ...statusItem(form.control, statuses, label("status")), id: "status" },
    ...(lost.isLost ? lostItems(form, lost, label) : []),
    {
      ...amountItem(form.control, "amount", {
        label: label("amount"),
        description: t("deal.form.amountHint"),
        currency,
      }),
      id: "amount",
    },
    {
      ...dateItem(form.control, "closeDate", label("closeDate")),
      id: "closeDate",
    },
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

export interface DealFormDialogProps {
  /** Угода для зміни; без неї — створення. */
  readonly deal?: Deal
  readonly onClose: () => void
  readonly onSaved: (deal: Deal) => void
  /** Куди повернути фокус після закриття: кнопка, що відкрила форму. */
  readonly finalFocus?: RefObject<HTMLElement | null>
}

/** Діалог змонтований, лише поки відкритий: `{editing ? <DealFormDialog … /> : null}`. */
export function DealFormDialog({
  deal,
  onClose,
  onSaved,
  finalFocus,
}: DealFormDialogProps) {
  const t = useDealsT()
  const kitT = useErpUiT(ukRecords)
  const { extension } = useDealsModule()
  const recordFields = useRecordFormFields(
    extension.deals?.fields,
    extension.deals?.form,
    {
      resource: DEALS,
      isNew: !deal,
      clientAfter: "title",
      responsibleAfter: "description",
    },
  )
  const ext = useExtensionForm(recordFields.fields, recordFields.changes)
  const [isCommentRequired, setCommentRequired] = useState(false)
  const schema = useDealSchema(ext.shape, isCommentRequired)
  // Конфлікт: `current` розбирає схема з полями розширення — їх видно в порівнянні.
  const recordSchema = useMemo(
    () => dealSchemaFor(extension.deals),
    [extension.deals],
  )
  const { toValues, emptyValues } = useDealFormValues(ext)
  const state = useRecordForm<DealFormValues, Deal>({
    resource: DEALS,
    record: deal,
    schema,
    defaultValues: deal ? toValues(deal) : emptyValues(),
    recordSchema,
    toPayload: (values, keys) => ({
      ...changedValues(
        values,
        MODULE_FIELDS,
        values.status === LOST_DEAL_STATUS
          ? keys
          : keys.filter((key) => !LOST_FIELDS.includes(key)),
        { closeDate: emptyToNull },
      ),
      ...ext.payload(values, keys),
    }),
    toValues,
    onSaved: (saved) => {
      toast.success(
        t(deal ? "deal.form.saved" : "deal.form.created", {
          name: saved.title,
        }),
      )
      onSaved(saved)
    },
    onUnchanged: onClose,
  })
  const lost = useLostFields(state.form, setCommentRequired)
  const moduleItems = useDealItems(state.form, lost)
  return (
    <RecordFormDialog
      onClose={onClose}
      title={t(deal ? "deal.form.editTitle" : "deal.form.createTitle")}
      description={deal?.title}
      submitLabel={kitT(deal ? "recordForm.save" : "recordForm.create")}
      state={state}
      items={applyKeyedChanges(moduleItems, ext.items(state.form.control), {
        locked: LOCKED_FIELDS,
      })}
      finalFocus={finalFocus}
    />
  )
}
