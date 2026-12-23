import { useCallback, useMemo, useState } from "react"
import { useSearchParams } from "react-router"

import { DataTable } from "@/registry/erp/data-table"
import {
  ListFilters,
  type ListFilterDefinition,
} from "@/registry/erp/list-filters"
import { usePinButtonColumn } from "@/registry/erp/pin-button"
import { SegmentedControl } from "@/registry/erp/segmented-control"
import { useSelectionAction } from "@/registry/erp/selection-action"
import { StatusTabs } from "@/registry/erp/status-tabs"
import { useListState } from "@/registry/hooks/use-list-state"
import { useRowSelection } from "@/registry/hooks/use-row-selection"
import type { DataTableColumn } from "@/registry/lib/data-table-core"
import { useFormat } from "@/registry/lib/format"
import type { BulkSelection } from "@/registry/lib/jobs"
import type { ListDefaults, ListTab } from "@/registry/lib/list-state"

import { Section } from "./Section"
import {
  BULK_MODES,
  clientById,
  CLIENTS,
  demoInvoices,
  INVOICE_STATUSES,
  messageFailure,
  PIN_LIMIT,
  selectInvoices,
  selectionTargets,
  useLightListsT,
  wait,
  type BulkMode,
  type Invoice,
} from "./light-lists-model"

const DEFAULTS: ListDefaults = {
  tab: "all",
  sort: { field: "number", order: "ASC" },
  sortFields: ["number", "date", "amount"],
}
const PER_PAGE = 10

/** Вкладки й фільтри; фільтр за клієнтом шукає в довіднику проекту. */
function useInvoiceSetup() {
  const t = useLightListsT()
  return useMemo(() => {
    const tabs: ListTab[] = [
      { id: "all", label: t("invoices.tabs.all"), filter: {} },
      ...INVOICE_STATUSES.map((status) => ({
        id: status,
        label: t(`invoices.tabs.${status}`),
        filter: { status },
      })),
    ]
    const filters: ListFilterDefinition[] = [
      {
        kind: "lookup",
        id: "client",
        field: "client",
        label: t("invoices.client"),
        source: CLIENTS.works,
      },
      {
        kind: "date-range",
        id: "date",
        field: "date",
        label: t("invoices.date"),
      },
      {
        kind: "money-range",
        id: "amount",
        field: "amount",
        label: t("invoices.amount"),
        currency: "UAH",
      },
    ]
    return { tabs, filters }
  }, [t])
}

type SetInvoices = React.Dispatch<React.SetStateAction<Invoice[]>>

function useInvoiceColumns(invoices: readonly Invoice[], set: SetInvoices) {
  const t = useLightListsT()
  const format = useFormat()
  const pinned = invoices.filter((invoice) => invoice.pinnedAt).length
  const pin = usePinButtonColumn<Invoice>(
    useCallback(
      (row) => ({
        recordId: row.id,
        pinned: row.pinnedAt > 0,
        name: row.number,
        onPinnedChange: async (next) => {
          await wait()
          if (next && pinned >= PIN_LIMIT)
            return messageFailure(t("invoices.pinLimit", { max: PIN_LIMIT }))
          set((now) =>
            now.map((item) =>
              item.id === row.id
                ? { ...item, pinnedAt: next ? Date.now() : 0 }
                : item,
            ),
          )
          return undefined
        },
      }),
      [pinned, set, t],
    ),
  )
  return useMemo<DataTableColumn<Invoice>[]>(
    () => [
      pin,
      {
        id: "number",
        header: t("invoices.number"),
        sortField: "number",
        cell: (row) => row.number,
        sticky: true,
        card: "title",
      },
      {
        id: "client",
        header: t("invoices.client"),
        cell: (row) => clientById(row.clientId)?.name,
        minWidth: 14,
        grow: 2,
        card: "subtitle",
      },
      {
        id: "date",
        header: t("invoices.date"),
        sortField: "date",
        cell: (row) => format.date(row.date, "medium"),
      },
      {
        id: "amount",
        header: t("invoices.amount"),
        sortField: "amount",
        align: "end",
        cell: (row) => format.money({ amount: row.amount, currency: "UAH" }),
      },
      {
        id: "status",
        header: t("invoices.status"),
        cell: (row) => t(`invoices.statuses.${row.status}`),
      },
    ],
    [pin, format, t],
  )
}

/** «Позначити оплаченими» на «сервері»: оплачені й чернетки не змінюються, з причиною. */
function useMarkPaid(
  invoices: readonly Invoice[],
  set: SetInvoices,
  mode: BulkMode,
) {
  const t = useLightListsT()
  return async (target: BulkSelection) => {
    await wait()
    if (mode === "offline") throw new TypeError("Failed to fetch")
    if (mode === "message") return messageFailure(t("invoices.monthClosed"))
    const targets = selectionTargets(invoices, target)
    const skipped = (status: Invoice["status"]) =>
      targets
        .filter((invoice) => invoice.status === status)
        .map(({ id, number }) => ({ id, title: number }))
    const paid = skipped("paid")
    const draft = skipped("draft")
    const changed = new Set(
      targets
        .filter(({ status }) => status !== "paid" && status !== "draft")
        .map(({ id }) => id),
    )
    set((now) =>
      now.map((item) =>
        changed.has(item.id) ? { ...item, status: "paid" } : item,
      ),
    )
    if (mode === "numbers")
      return { succeeded: changed.size, failed: paid.length + draft.length }
    return {
      succeeded: changed.size,
      failures: [
        { reason: t("invoices.reasons.paid"), items: paid },
        { reason: t("invoices.reasons.draft"), items: draft },
      ],
    }
  }
}

export function InvoicesSection() {
  const t = useLightListsT()
  const [params, setParams] = useSearchParams()
  const [invoices, setInvoices] = useState(demoInvoices)
  const [mode, setMode] = useState<BulkMode>("reasons")
  const { tabs, filters } = useInvoiceSetup()
  const list = useListState({
    params,
    onParamsChange: setParams,
    defaults: DEFAULTS,
    tabs,
    filters,
    views: [],
  })
  const { state, queryFilter } = list
  const selection = useRowSelection([queryFilter])
  const listKey = JSON.stringify([queryFilter, state.sort])
  const [paging, setPaging] = useState({ listKey, page: 1 })
  const page = paging.listKey === listKey ? paging.page : 1

  const found = selectInvoices(invoices, queryFilter, state.sort)
  const counts = Object.fromEntries(
    tabs.map((tab) => [
      tab.id,
      selectInvoices(invoices, { ...state.filter, ...tab.filter }, state.sort)
        .length,
    ]),
  )
  const columns = useInvoiceColumns(invoices, setInvoices)
  const bulk = { selection, filter: queryFilter }
  const pay = useSelectionAction({
    ...bulk,
    label: t("invoices.pay.label"),
    icon: "approve",
    variant: "default",
    texts: {
      title: (count, value) => t("invoices.pay.title", { count, value }),
      description: t("invoices.pay.description"),
      confirm: (count, value) => t("invoices.pay.confirm", { count, value }),
    },
    onRun: useMarkPaid(invoices, setInvoices, mode),
  })
  const remove = useSelectionAction({
    ...bulk,
    label: t("invoices.remove.label"),
    icon: "delete",
    reason: "required",
    destructive: true,
    texts: {
      title: (count, value) => t("invoices.remove.title", { count, value }),
      description: t("invoices.remove.description"),
      confirm: (count, value) => t("invoices.remove.confirm", { count, value }),
    },
    onRun: async (target) => {
      await wait()
      const gone = new Set(selectionTargets(invoices, target).map((i) => i.id))
      setInvoices((now) => now.filter((item) => !gone.has(item.id)))
      return { succeeded: gone.size }
    },
  })
  const send = useSelectionAction({
    ...bulk,
    label: t("invoices.send.label"),
    deniedReason: t("invoices.send.denied"),
    texts: { title: () => "", description: "", confirm: () => "" },
    onRun: () => Promise.resolve({ succeeded: 0 }),
  })

  return (
    <Section
      title={t("invoices.title")}
      description={t("invoices.description")}
    >
      <SegmentedControl<BulkMode>
        aria-label={t("invoices.modeLabel")}
        value={mode}
        onValueChange={setMode}
        options={BULK_MODES.map((value) => ({
          value,
          label: t(`invoices.modes.${value}`),
        }))}
      />
      <StatusTabs
        label={t("invoices.status")}
        tabs={tabs}
        value={state.tab}
        onValueChange={list.setTab}
        counts={counts}
      />
      <ListFilters
        filters={filters}
        value={state.filter}
        onValueChange={list.setFilter}
        searchPlaceholder={t("invoices.search")}
      />
      <DataTable
        label={t("invoices.title")}
        columns={columns}
        rows={found.slice((page - 1) * PER_PAGE, page * PER_PAGE)}
        getRowId={(row) => String(row.id)}
        pagination={{
          page,
          perPage: PER_PAGE,
          total: found.length,
          onPageChange: (next) => {
            setPaging({ listKey, page: next })
          },
        }}
        sort={state.sort}
        onSortChange={list.setSort}
        isPinned={(row) => row.pinnedAt > 0}
        isFiltered={list.isFiltered}
        onResetFilters={() => {
          list.applyView(null)
        }}
        selection={selection}
        rowLabel={(row) => row.number}
        bulkActions={(count) => (
          <>
            {pay.button(count)}
            {remove.button(count)}
            {send.button(count)}
          </>
        )}
      />
      {pay.dialog}
      {remove.dialog}
    </Section>
  )
}
