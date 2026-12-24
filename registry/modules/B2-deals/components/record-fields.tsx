import { useMemo } from "react"

import { RecordLink } from "@/components/erp/record-link"
import { useExtensionFields } from "@/lib/extension-fields"
import type { FilterDefinition } from "@/lib/filters"
import { RecordLabel } from "@/lib/record-label"

import {
  CLIENT_ID,
  clientExtensionField,
  RESPONSIBLE_ID,
  responsibleExtensionField,
  SOURCE,
  type DealsClients,
} from "../contract"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"
import { useLeadSources } from "./statuses"

/**
 * Поля-записи модуля — «Відповідальний» (довідник `users`, ADR-0039) і «Клієнт» угоди (ресурс клієнтів з опції
 * фабрики): колонка списку, фільтр панелі й поле шапки картки з підписом із сервера, як у поля-запису розширення
 * (ADR-0030). Ключ поля один усюди — ним його ховає розширення (`hide`).
 */
export function useRecordFields() {
  const t = useDealsT()
  const { clients } = useDealsModule()
  const fields = useMemo(
    () => [
      responsibleExtensionField(t("responsible.label")),
      clientExtensionField(t("deals.columns.clientId"), clients),
    ],
    [t, clients],
  )
  const api = useExtensionFields(fields)
  return useMemo(() => {
    // Клієнт важливіший за відповідального: на вузькому екрані колонка відповідального ховається першою.
    const recordField = <K extends string>(
      id: K,
      minWidth: number,
      priority: number,
    ) => {
      const header = (record: unknown) => ({
        ...api.displayEntry({ id }, record),
        id,
      })
      return {
        column: { ...api.column({ id, minWidth, priority }), id },
        filter: { ...api.filter({ id }), id },
        headerField: header,
      }
    }
    return {
      client: recordField(CLIENT_ID, 14, 4),
      responsible: recordField(RESPONSIBLE_ID, 12, 6),
    }
  }, [api])
}

/** Фільтр «Джерело» списку лідів: джерела модуля й розширення. */
export function useSourceFilter(): FilterDefinition & { id: typeof SOURCE } {
  const t = useDealsT()
  const sources = useLeadSources()
  return useMemo(
    () => ({
      kind: "options",
      id: SOURCE,
      field: SOURCE,
      label: t("leads.columns.source"),
      options: sources.options.map(({ id, label }) => ({ value: id, label })),
    }),
    [t, sources],
  )
}

/** Запис ресурсу з опцій фабрики (клієнт, контакт) назвою з сервера; з адресою картки — посиланням. */
export function SourceRecordValue({
  source,
  id,
}: {
  source: DealsClients
  id: string
}) {
  const label = (
    <RecordLabel
      resource={source.resource}
      id={id}
      labelField={source.labelField}
    />
  )
  return source.href ? (
    <RecordLink to={source.href(id)}>{label}</RecordLink>
  ) : (
    label
  )
}
