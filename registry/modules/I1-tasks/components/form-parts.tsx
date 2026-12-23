import { useMemo } from "react"
import type { Control, FieldValues, Path } from "react-hook-form"
import { z } from "zod"

import { DateInput, useDateIssueText } from "@/components/erp/date-input"
import { FormField } from "@/components/erp/form"
import { FormSelect } from "@/components/erp/form-select"
import type { RecordFormItem } from "@/components/erp/record-form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useMe } from "@/hooks/use-me"
import type { ExtensionField } from "@/lib/extension-fields"
import type { ExtensionFormChanges } from "@/lib/extension-form"
import { useErpUiT } from "@/lib/i18n"
import { permissionScope } from "@/lib/roles"
import type { ResolvedStatuses } from "@/lib/statuses"

import {
  DESCRIPTION_MAX_LENGTH,
  MILESTONE,
  milestoneExtensionField,
  PROJECT_ID,
  projectExtensionField,
  RESPONSIBLE_ID,
  responsibleExtensionField,
  TITLE_MAX_LENGTH,
} from "../contract"
import { useTasksT } from "../use-tasks-t"

/**
 * Спільне для форм задачі й проекту (ADR-0026): схеми полів назви, строку й опису з текстами помилок
 * мовою інтерфейсу, поля модуля в порядку форми й поля-записи (проект, відповідальний) як поля
 * розширення: вибір із пошуком на сервері, підпис і порівняння при конфлікті дає кіт (ADR-0030).
 */

/** Значення спільних полів форми; назва задачі — `title`, проекту — `name`. */
export interface CommonFormValues extends FieldValues {
  status: string
  dueDate: string
  description: string
}

/** Схеми назви, строку («» — без строку) й опису мовою інтерфейсу. */
export function useCommonSchemas() {
  const t = useTasksT()
  const kitT = useErpUiT()
  const dateIssue = useDateIssueText()
  return useMemo(
    () => ({
      title: z
        .string()
        .trim()
        .min(1, kitT("validation.required"))
        .max(
          TITLE_MAX_LENGTH,
          t("form.tooLong", { max: String(TITLE_MAX_LENGTH) }),
        ),
      status: z.string(),
      dueDate: z.string().superRefine((value, ctx) => {
        const issue = value ? dateIssue(value) : null
        if (issue) ctx.addIssue({ code: "custom", message: issue })
      }),
      description: z
        .string()
        .max(
          DESCRIPTION_MAX_LENGTH,
          t("form.tooLong", { max: String(DESCRIPTION_MAX_LENGTH) }),
        ),
    }),
    [t, kitT, dateIssue],
  )
}

/** Строк форми → запит: порожнє поле — без строку (`null`). */
const dueDateOf = (value: string) => value || null

/** Поля модуля з `keys` для запиту; строк — `null` замість порожнього. */
export function changedFields<K extends string>(
  values: Readonly<Record<string, unknown>>,
  fields: readonly K[],
  keys: readonly string[],
): Partial<Record<K, unknown>> {
  const changed = fields.filter((field) => keys.includes(field))
  return Object.fromEntries(
    changed.map((field) => [
      field,
      field === "dueDate"
        ? dueDateOf(typeof values[field] === "string" ? values[field] : "")
        : values[field],
    ]),
  ) as Partial<Record<K, unknown>>
}

/**
 * Поля назви, етапу чи статусу, строку й опису. `name` — поле назви (`title` чи `name`), `labels` —
 * підписи мовою інтерфейсу.
 */
export function useCommonItems<V extends CommonFormValues>(
  control: Control<V>,
  statuses: ResolvedStatuses,
  {
    name,
    labels,
  }: {
    name: "title" | "name"
    labels: Record<"title" | "status" | "dueDate" | "description", string>
  },
) {
  const field = (key: string) => key as Path<V>
  const title: RecordFormItem = {
    id: name,
    label: labels.title,
    wide: true,
    render: (props) => (
      <FormField
        {...props}
        control={control}
        name={field(name)}
        render={({ field: input, control: aria }) => (
          <Input {...input} {...aria} />
        )}
      />
    ),
  }
  const status: RecordFormItem = {
    id: "status",
    label: labels.status,
    text: (value) =>
      typeof value === "string"
        ? (statuses.byId.get(value)?.label ?? value)
        : null,
    render: (props) => (
      <FormField
        {...props}
        control={control}
        name={field("status")}
        render={({ field: input, control: aria }) => (
          <FormSelect
            {...aria}
            ref={input.ref}
            items={statuses.options.map((option) => ({
              value: option.id,
              label: option.label,
            }))}
            value={String(input.value)}
            missingLabel={statuses.byId.get(String(input.value))?.label}
            onValueChange={input.onChange}
            onBlur={input.onBlur}
          />
        )}
      />
    ),
  }
  const dueDate: RecordFormItem = {
    id: "dueDate",
    label: labels.dueDate,
    render: (props) => (
      <FormField
        {...props}
        control={control}
        name={field("dueDate")}
        render={({ field: input, control: aria }) => (
          <DateInput
            {...aria}
            ref={input.ref}
            value={String(input.value)}
            onValueChange={input.onChange}
            onBlur={input.onBlur}
          />
        )}
      />
    ),
  }
  const description: RecordFormItem = {
    id: "description",
    label: labels.description,
    wide: true,
    render: (props) => (
      <FormField
        {...props}
        control={control}
        name={field("description")}
        render={({ field: input, control: aria }) => (
          <Textarea {...input} {...aria} rows={4} />
        )}
      />
    ),
  }
  return { title, status, dueDate, description }
}

/**
 * Поля-записи форми (проект задачі й відповідальний) і віха задачі (так/ні, ADR-0115) як поля
 * розширення, якщо розширення їх не сховало: схема, значення, вибір і порівняння при конфлікті — ті
 * самі, що в поля розширення.
 */
export function useRecordFormFields<K extends string>(
  fields: readonly ExtensionField[] | undefined,
  changes: ExtensionFormChanges<K> | undefined,
  {
    resource,
    isNew,
    isPersonal = false,
    responsibleAfter,
    projectAfter,
    milestoneAfter,
  }: {
    /** Ресурс форми: обсяг права читання вирішує, чи зникне запис після передачі. */
    resource: string
    isNew: boolean
    /** Особиста задача: після передачі колезі зникає в будь-якого автора (ADR-0114). */
    isPersonal?: boolean
    /** Поле форми, після якого стоїть відповідальний. */
    responsibleAfter: K
    /** Поле форми, після якого стоїть проект; без нього — проекту у формі немає. */
    projectAfter?: K
    /** Поле форми, після якого стоїть «Віха»; без нього — віхи у формі немає. */
    milestoneAfter?: K
  },
): {
  fields: readonly ExtensionField[] | undefined
  changes: ExtensionFormChanges<K> | undefined
} {
  const t = useTasksT()
  const responsibleLabel = t("responsible.label")
  const projectLabel = t("task.form.fields.projectId")
  const { data: me } = useMe()
  // «Більше не буде вашим» — лише коли так і є: обсяг «Свої» (ADR-0039) чи особиста задача.
  const leavesOnTransfer =
    isPersonal ||
    (me ? permissionScope(me.permissions, resource, "read") === "own" : false)
  const responsibleHint = isNew
    ? t("responsible.createHint")
    : leavesOnTransfer
      ? t("responsible.transferHint")
      : undefined
  const projectHint = t("task.form.projectHint")
  const milestoneLabel = t("task.form.fields.milestone")
  const milestoneHint = t("task.form.milestoneHint")
  return useMemo(() => {
    const hidden: readonly string[] = changes?.hide ?? []
    const added = [
      ...(projectAfter !== undefined && !hidden.includes(PROJECT_ID)
        ? [
            {
              field: projectExtensionField(projectLabel),
              item: {
                id: PROJECT_ID,
                place: { after: projectAfter },
                description: projectHint,
              },
            },
          ]
        : []),
      ...(milestoneAfter !== undefined && !hidden.includes(MILESTONE)
        ? [
            {
              field: milestoneExtensionField(milestoneLabel),
              item: {
                id: MILESTONE,
                place: { after: milestoneAfter },
                description: milestoneHint,
              },
            },
          ]
        : []),
      ...(hidden.includes(RESPONSIBLE_ID)
        ? []
        : [
            {
              field: responsibleExtensionField(responsibleLabel),
              item: {
                id: RESPONSIBLE_ID,
                place: { after: responsibleAfter },
                description: responsibleHint,
              },
            },
          ]),
    ]
    if (!added.length) return { fields, changes }
    return {
      fields: [...(fields ?? []), ...added.map(({ field }) => field)],
      changes: {
        ...changes,
        add: [...(changes?.add ?? []), ...added.map(({ item }) => item)],
      },
    }
  }, [
    fields,
    changes,
    projectAfter,
    milestoneAfter,
    responsibleAfter,
    projectLabel,
    projectHint,
    milestoneLabel,
    milestoneHint,
    responsibleLabel,
    responsibleHint,
  ])
}
