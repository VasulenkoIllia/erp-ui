import { useMemo } from "react"
import type { Control, FieldValues, Path } from "react-hook-form"
import { z } from "zod"

import { FormField } from "@/components/erp/form"
import { FormSelect } from "@/components/erp/form-select"
import type { RecordFormItem } from "@/components/erp/record-form"
import type { ExtensionField } from "@/lib/extension-fields"
import type { ExtensionFormChanges } from "@/lib/extension-form"
import { useErpUiT } from "@/lib/i18n"
import { ukRecords } from "@/lib/i18n-uk-records"
import type { ResolvedStatuses } from "@/lib/statuses"

import {
  CLIENT_ID,
  clientExtensionField,
  DESCRIPTION_MAX_LENGTH,
  RESPONSIBLE_ID,
  responsibleExtensionField,
  TITLE_MAX_LENGTH,
} from "../contract"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"
import { useSeesOwnOnly } from "./handover"

/**
 * Спільне для форм угоди й ліда (ADR-0026): тексти помилок назви й опису мовою інтерфейсу, вибір стадії чи стану,
 * поля-записи (клієнт, відповідальний) як поля розширення — вибір із пошуком на сервері, підпис і порівняння при
 * конфлікті дає кіт (ADR-0030).
 */

/** Схеми обов'язкової назви (ім'я ліда) і необов'язкових тексту до 200 символів та опису. */
export function useTextSchemas() {
  const t = useDealsT()
  const kitT = useErpUiT()
  return useMemo(() => {
    const tooLong = (max: number) => t("form.tooLong", { max: String(max) })
    return {
      required: z
        .string()
        .trim()
        .min(1, kitT("validation.required"))
        .max(TITLE_MAX_LENGTH, tooLong(TITLE_MAX_LENGTH)),
      optional: z.string().max(TITLE_MAX_LENGTH, tooLong(TITLE_MAX_LENGTH)),
      description: z
        .string()
        .max(DESCRIPTION_MAX_LENGTH, tooLong(DESCRIPTION_MAX_LENGTH)),
    }
  }, [t, kitT])
}

/**
 * Значення змінених полів модуля для запиту: `toRequest` перетворює поле форми на значення контракту
 * (порожній рядок дати чи джерела — `null`).
 */
export function changedValues<K extends string>(
  values: Readonly<Record<string, unknown>>,
  fields: readonly K[],
  keys: readonly string[],
  toRequest: Partial<Record<K, (value: unknown) => unknown>> = {},
): Partial<Record<K, unknown>> {
  const entries = fields
    .filter((field) => keys.includes(field))
    .map((field) => {
      const convert = toRequest[field]
      return [field, convert ? convert(values[field]) : values[field]]
    })
  return Object.fromEntries(entries) as Partial<Record<K, unknown>>
}

/** Порожній рядок форми — `null` у запиті: дата без значення, джерело «Не вказано». */
export const emptyToNull = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : null

/** Вибір стадії угоди чи стану ліда з варіантів модуля й розширення. */
export function statusItem<V extends FieldValues>(
  control: Control<V>,
  statuses: ResolvedStatuses,
  label: string,
): RecordFormItem {
  return {
    id: "status",
    label,
    text: (value) =>
      typeof value === "string"
        ? (statuses.byId.get(value)?.label ?? value)
        : null,
    render: (props) => (
      <FormField
        {...props}
        control={control}
        name={"status" as Path<V>}
        render={({ field: input, control: aria }) => (
          <FormSelect
            {...aria}
            ref={input.ref}
            items={statuses.options.map(({ id, label: text }) => ({
              value: id,
              label: text,
            }))}
            value={String(input.value)}
            onValueChange={input.onChange}
            onBlur={input.onBlur}
          />
        )}
      />
    ),
  }
}

/** Варіанти необов'язкового вибору: перший — «Не вказано» (`null`). */
export function useOptionalItems(options: ResolvedStatuses["options"]) {
  const kitT = useErpUiT(ukRecords)
  return useMemo(
    () => [
      { value: null, label: kitT("recordForm.notSet") },
      ...options.map(({ id, label }) => ({ value: id, label })),
    ],
    [kitT, options],
  )
}

/**
 * Клієнт угоди (за `clientAfter`) і відповідальний як поля розширення, якщо розширення їх не сховало. Підказка
 * відповідального: у новому записі — «відповідальним станете ви», у наявному на «Свої» — запис після передачі
 * зникне (ADR-0039).
 */
export function useRecordFormFields<K extends string>(
  fields: readonly ExtensionField[] | undefined,
  changes: ExtensionFormChanges<K> | undefined,
  options: {
    resource: string
    isNew: boolean
    responsibleAfter: K
    clientAfter?: K
  },
): {
  fields: readonly ExtensionField[] | undefined
  changes: ExtensionFormChanges<K> | undefined
} {
  const t = useDealsT()
  const { clients } = useDealsModule()
  const seesOwnOnly = useSeesOwnOnly(options.resource)
  const { isNew, responsibleAfter, clientAfter } = options
  const responsibleHint = isNew
    ? t("responsible.createHint")
    : seesOwnOnly
      ? t("responsible.transferHint")
      : undefined
  const responsibleLabel = t("responsible.label")
  const clientLabel = t("deal.form.fields.clientId")
  return useMemo(() => {
    const hidden: readonly string[] = changes?.hide ?? []
    const client =
      clientAfter === undefined || hidden.includes(CLIENT_ID)
        ? []
        : [
            {
              field: clientExtensionField(clientLabel, clients),
              item: { id: CLIENT_ID, place: { after: clientAfter } },
            },
          ]
    const responsible = hidden.includes(RESPONSIBLE_ID)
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
        ]
    const added = [...client, ...responsible]
    if (added.length === 0) return { fields, changes }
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
    clients,
    clientAfter,
    clientLabel,
    responsibleAfter,
    responsibleHint,
    responsibleLabel,
  ])
}
