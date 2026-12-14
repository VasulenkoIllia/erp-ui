import { useAuthenticated } from "@/lib/ra-core"
import { useMemo, useRef, useState } from "react"
import { useNavigate, useSearchParams } from "react-router"

import { AccessButton } from "@/components/erp/access-button"
import { PageHeader } from "@/components/erp/page-header"
import { PageSkeleton, PageState } from "@/components/erp/page-state"
import { TrashLink } from "@/components/erp/trash-link"
import {
  ListReport,
  useListReport,
  type ListReportAction,
  type ListReportLayout,
} from "@/components/templates/list-report"
import { useExtendedList } from "@/hooks/use-extended-list"
import { useMe } from "@/hooks/use-me"
import { usePageHeading } from "@/hooks/use-page-heading"
import { LAYOUT_ICONS, MODULE_ICONS } from "@/lib/icons"
import type { ListDefaults, ListTab } from "@/lib/list-state"
import { isPinned } from "@/lib/pins"

import { DealBoard } from "../components/deal-board"
import { DealForecast } from "../components/deal-forecast"
import { useDealColumns } from "../components/deal-columns"
import { DealFormDialog, usePreloadDealForm } from "../components/form-dialogs"
import { useAnnounceHandover } from "../components/handover"
import { useRecordFields } from "../components/record-fields"
import { useDealStatuses } from "../components/statuses"
import { DEALS, isOpenDealStatus, RESPONSIBLE_ID, type Deal } from "../contract"
import type { DealColumnId, DealIds, DealTabId } from "../extension"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"

/** Без параметрів в адресі: відкриті угоди дошкою, найближче закриття першим. */
const DEAL_LIST_DEFAULTS: Omit<ListDefaults, "layouts"> = {
  tab: "open",
  sort: { field: "closeDate", order: "ASC" },
  sortFields: ["closeDate", "amount", "title"],
}

/** Назва — заголовок картки на телефоні й посилання на картку: розширення її не ховає. */
const LOCKED_COLUMNS: readonly DealColumnId[] = ["title"]

/**
 * Список угод на шаблоні List Report сторінками (SPEC §7; ADR-0022, ADR-0091, ADR-0116, ADR-0117): подання «Дошка»
 * (воронка, стадії колонками з сумами), «Таблиця» і «Прогноз» (зважена сума за місяцями закриття), вкладки «Відкриті», «Мої», «Виграні», «Програні», «Усі», фільтри
 * «Клієнт» і «Відповідальний», пошук за назвою, закріплення вгорі. «Створити угоду» — форма в діалозі
 * (ADR-0026), після створення — картка нової угоди.
 */
export function DealsListPage() {
  const t = useDealsT()
  const { paths, preload } = useDealsModule()
  const navigate = useNavigate()
  const announceHandover = useAnnounceHandover("deal", DEALS)
  // Без сесії ra-core перенаправить на вхід і повернеться сюди після входу.
  const { isPending } = useAuthenticated()
  // Вкладка «Мої» фільтрує за `id` людини: поки профілю немає, список не просить чужих угод.
  const { isPending: isMePending } = useMe()
  const heading = usePageHeading(t("deals.title"))
  const [isCreating, setCreating] = useState(false)
  const createButton = useRef<HTMLElement | null>(null)
  usePreloadDealForm("create")
  const headerActions: (ListReportAction & { id: "trash" | "create" })[] = [
    {
      id: "trash",
      node: (
        <TrashLink resource={DEALS} to={paths.dealsTrash} preload={preload} />
      ),
    },
    {
      id: "create",
      node: (
        <AccessButton
          resource={DEALS}
          action="create"
          icon="create"
          label={t("deals.create")}
          deniedReason={t("deals.createDenied")}
          variant="default"
          onClick={(event) => {
            createButton.current = event.currentTarget
            setCreating(true)
          }}
        />
      ),
    },
  ]
  const closeForm = () => {
    setCreating(false)
  }
  return (
    <div className="space-y-6">
      <PageHeader
        title={t("deals.title")}
        description={t("deals.lead")}
        headingRef={heading}
        actions={isPending ? undefined : headerActions}
      />
      {isPending || isMePending ? <PageSkeleton rows={8} /> : <DealList />}
      {isCreating ? (
        <DealFormDialog
          finalFocus={createButton}
          onClose={closeForm}
          onSaved={(deal) => {
            closeForm()
            if (announceHandover(deal)) return
            void navigate(paths.deal(String(deal.id)))
          }}
        />
      ) : null}
    </div>
  )
}

/** Вкладки угод: відкриті стадії (з розширенням), свої, виграні, програні, усі. */
function useDealTabs(
  openStatuses: readonly string[],
): (ListTab & { id: DealTabId })[] {
  const t = useDealsT()
  const { data: me } = useMe()
  return useMemo(() => {
    const tab = (id: DealTabId, filter: ListTab["filter"]) => ({
      id,
      label: t(`deals.tabs.${id}`),
      filter,
    })
    return [
      tab("open", { status: [...openStatuses] }),
      // Без профілю (збій `/me`) «Мої» показали б усі угоди під цим підписом: вкладки немає.
      ...(me ? [tab("mine", { [RESPONSIBLE_ID]: me.id })] : []),
      tab("won", { status: "won" }),
      tab("lost", { status: "lost" }),
      tab("all", {}),
    ]
  }, [t, openStatuses, me])
}

function DealList() {
  const t = useDealsT()
  const { extension } = useDealsModule()
  const [searchParams, setSearchParams] = useSearchParams()
  const statuses = useDealStatuses()
  const columns = useDealColumns(statuses)
  const { client, responsible } = useRecordFields()
  const filters = useMemo(
    () => [client.filter, responsible.filter],
    [client, responsible],
  )
  // Усі відомі стадії, і сховані розширенням: їхні угоди лишаються у «Відкритих» (у таблиці).
  const openStatuses = useMemo(
    () => [...statuses.byId.keys()].filter(isOpenDealStatus),
    [statuses.byId],
  )
  const tabs = useDealTabs(openStatuses)
  const layouts = useMemo<ListReportLayout[]>(
    () => [
      {
        id: "board",
        label: t("deals.layouts.board"),
        icon: LAYOUT_ICONS.board,
        component: DealBoard,
      },
      {
        id: "table",
        label: t("deals.layouts.table"),
        icon: LAYOUT_ICONS.table,
      },
      {
        id: "forecast",
        label: t("deals.layouts.forecast"),
        icon: LAYOUT_ICONS.forecast,
        component: DealForecast,
      },
    ],
    [t],
  )
  const list = useExtendedList<Deal, DealIds>(
    columns,
    filters,
    tabs,
    extension.deals,
    LOCKED_COLUMNS,
  )
  const report = useListReport({
    resource: DEALS,
    params: searchParams,
    onParamsChange: setSearchParams,
    defaults: DEAL_LIST_DEFAULTS,
    tabs: list.tabs,
    filters: list.filters,
    layouts,
  })
  return (
    <ListReport
      report={report}
      mode="pages"
      tabsLabel={t("deals.tabsLabel")}
      searchPlaceholder={t("deals.search")}
      tableLabel={t("deals.tableLabel")}
      columns={list.columns}
      isPinned={isPinned}
      countLabel={(count, value) => t("deals.count", { count, value })}
      empty={
        <PageState
          kind="empty"
          icon={MODULE_ICONS.B2}
          title={t("deals.empty.title")}
          description={t("deals.empty.description")}
        />
      }
    />
  )
}
