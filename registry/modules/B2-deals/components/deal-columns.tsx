import { useMemo } from "react"

import { usePinColumn } from "@/components/erp/pin-toggle"
import { RecordLink } from "@/components/erp/record-link"
import { StatusBadge } from "@/components/erp/status-badge"
import { useCompanyToday } from "@/hooks/use-company-today"
import type { DataTableColumn } from "@/lib/data-table-core"
import type { ResolvedStatuses } from "@/lib/statuses"

import { DEALS, type Deal } from "../contract"
import type { DealColumnId } from "../extension"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"
import { CloseDate, DealAmount } from "./deal-values"
import { useRecordFields } from "./record-fields"

type DealColumn = DataTableColumn<Deal> & { id: DealColumnId }

export const dealTitle = (deal: Deal) => deal.title

/** Назва угоди-посилання на картку. */
export function DealTitle({
  deal,
  fromList,
}: {
  deal: Deal
  fromList?: boolean
}) {
  const { paths, preload } = useDealsModule()
  return (
    <RecordLink to={paths.deal(deal.id)} preload={preload} fromList={fromList}>
      {deal.title}
    </RecordLink>
  )
}

/**
 * Колонки таблиці угод: закріплення, назва-посилання, стадія, клієнт, сума (праворуч), відповідальний, закриття;
 * на телефоні — картки з назвою. Ключі — `DealColumnId`.
 */
export function useDealColumns(
  statuses: ResolvedStatuses,
): readonly DealColumn[] {
  const t = useDealsT()
  const { today } = useCompanyToday()
  const { client, responsible } = useRecordFields()
  const pin = usePinColumn<Deal>({ resource: DEALS, name: dealTitle })
  return useMemo(
    (): DealColumn[] => [
      { ...pin, id: "pin" },
      {
        id: "title",
        header: t("deals.columns.title"),
        cell: (deal) => <DealTitle deal={deal} fromList />,
        sortField: "title",
        minWidth: 14,
        grow: 3,
        sticky: true,
        card: "title",
      },
      {
        id: "status",
        header: t("deals.columns.status"),
        cell: (deal) => (
          <StatusBadge status={statuses.byId.get(deal.status) ?? deal.status} />
        ),
        minWidth: 9,
        card: "badge",
      },
      client.column,
      {
        id: "amount",
        header: t("deals.columns.amount"),
        cell: (deal) => <DealAmount amount={deal.amount} />,
        sortField: "amount",
        align: "end",
        minWidth: 9,
      },
      responsible.column,
      {
        id: "closeDate",
        header: t("deals.columns.closeDate"),
        cell: (deal) => (
          <CloseDate
            closeDate={deal.closeDate}
            status={deal.status}
            today={today}
          />
        ),
        sortField: "closeDate",
        minWidth: 9,
      },
    ],
    [t, today, pin, statuses, client, responsible],
  )
}
