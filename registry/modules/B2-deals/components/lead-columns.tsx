import { useMemo } from "react"

import { usePinColumn } from "@/components/erp/pin-toggle"
import { RecordLink } from "@/components/erp/record-link"
import { StatusBadge } from "@/components/erp/status-badge"
import type { DataTableColumn } from "@/lib/data-table-core"
import type { ResolvedStatuses } from "@/lib/statuses"

import { LEADS, type Lead } from "../contract"
import type { LeadColumnId } from "../extension"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"
import { useRecordFields } from "./record-fields"

type LeadColumn = DataTableColumn<Lead> & { id: LeadColumnId }

export const leadName = (lead: Lead) => lead.name

/**
 * Колонки таблиці лідів: закріплення, ім'я-посилання, компанія, стан, джерело, відповідальний; на телефоні —
 * картки з ім'ям. Ключі — `LeadColumnId`.
 */
export function useLeadColumns(
  statuses: ResolvedStatuses,
  sources: ResolvedStatuses,
): readonly LeadColumn[] {
  const t = useDealsT()
  const { paths, preload } = useDealsModule()
  const { responsible } = useRecordFields()
  const pin = usePinColumn<Lead>({ resource: LEADS, name: leadName })
  return useMemo(
    (): LeadColumn[] => [
      { ...pin, id: "pin" },
      {
        id: "name",
        header: t("leads.columns.name"),
        cell: (lead) => (
          <RecordLink to={paths.lead(lead.id)} preload={preload} fromList>
            {lead.name}
          </RecordLink>
        ),
        sortField: "name",
        minWidth: 14,
        grow: 2,
        sticky: true,
        card: "title",
      },
      {
        id: "organizationName",
        header: t("leads.columns.organizationName"),
        cell: (lead) => lead.organizationName,
        sortField: "organizationName",
        minWidth: 12,
        grow: 2,
      },
      {
        id: "status",
        header: t("leads.columns.status"),
        cell: (lead) => (
          <StatusBadge status={statuses.byId.get(lead.status) ?? lead.status} />
        ),
        minWidth: 9,
        card: "badge",
      },
      {
        id: "source",
        header: t("leads.columns.source"),
        cell: (lead) =>
          lead.source
            ? (sources.byId.get(lead.source)?.label ?? lead.source)
            : null,
        minWidth: 9,
        priority: 6,
      },
      responsible.column,
    ],
    [t, paths, preload, pin, statuses, sources, responsible],
  )
}
