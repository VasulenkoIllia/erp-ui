import { useAuthenticated } from "@/lib/ra-core"
import { useMemo, useRef, useState } from "react"
import { useNavigate, useSearchParams } from "react-router"

import { AccessButton } from "@/components/erp/access-button"
import { PageHeader } from "@/components/erp/page-header"
import { PageSkeleton, PageState } from "@/components/erp/page-state"
import { TrashLink } from "@/components/erp/trash-link"
import { ListReport, useListReport } from "@/components/templates/list-report"
import { useExtendedList } from "@/hooks/use-extended-list"
import { useMe } from "@/hooks/use-me"
import { usePageHeading } from "@/hooks/use-page-heading"
import { SHELL_ICONS } from "@/lib/icons"
import type { ListDefaults, ListTab } from "@/lib/list-state"
import { isPinned } from "@/lib/pins"

import { LeadFormDialog, usePreloadLeadForm } from "../components/form-dialogs"
import { useAnnounceHandover } from "../components/handover"
import { useLeadColumns } from "../components/lead-columns"
import { useRecordFields, useSourceFilter } from "../components/record-fields"
import { useLeadSources, useLeadStatuses } from "../components/statuses"
import { isOpenLeadStatus, LEADS, RESPONSIBLE_ID, type Lead } from "../contract"
import type { LeadColumnId, LeadIds, LeadTabId } from "../extension"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"

/** Без параметрів в адресі: відкриті ліди за іменем. */
const LEAD_LIST_DEFAULTS: ListDefaults = {
  tab: "open",
  sort: { field: "name", order: "ASC" },
  sortFields: ["name", "organizationName"],
}

const LOCKED_COLUMNS: readonly LeadColumnId[] = ["name"]

/**
 * Список лідів на шаблоні List Report сторінками (SPEC §7; ADR-0022, ADR-0116): вкладки «Відкриті», «Мої»,
 * «Кваліфіковані», «Відхилені», «Усі», фільтри «Джерело» й «Відповідальний», пошук за іменем чи компанією,
 * закріплення вгорі. «Створити лід» — форма в діалозі, після створення — картка нового ліда.
 */
export function LeadsListPage() {
  const t = useDealsT()
  const { paths, preload } = useDealsModule()
  const navigate = useNavigate()
  const announceHandover = useAnnounceHandover("lead", LEADS)
  const { isPending } = useAuthenticated()
  const { isPending: isMePending } = useMe()
  const heading = usePageHeading(t("leads.title"))
  const [isCreating, setCreating] = useState(false)
  const createButton = useRef<HTMLElement | null>(null)
  usePreloadLeadForm("create")
  return (
    <div className="space-y-6">
      <PageHeader
        title={t("leads.title")}
        description={t("leads.lead")}
        headingRef={heading}
        actions={
          isPending
            ? undefined
            : [
                {
                  id: "trash",
                  node: (
                    <TrashLink
                      resource={LEADS}
                      to={paths.leadsTrash}
                      preload={preload}
                    />
                  ),
                },
                {
                  id: "create",
                  node: (
                    <AccessButton
                      resource={LEADS}
                      action="create"
                      icon="create"
                      label={t("leads.create")}
                      deniedReason={t("leads.createDenied")}
                      variant="default"
                      onClick={(event) => {
                        createButton.current = event.currentTarget
                        setCreating(true)
                      }}
                    />
                  ),
                },
              ]
        }
      />
      {isPending || isMePending ? <PageSkeleton rows={8} /> : <LeadList />}
      {isCreating ? (
        <LeadFormDialog
          finalFocus={createButton}
          onClose={() => {
            setCreating(false)
          }}
          onSaved={(lead) => {
            setCreating(false)
            if (!announceHandover(lead))
              void navigate(paths.lead(String(lead.id)))
          }}
        />
      ) : null}
    </div>
  )
}

/** Вкладки лідів: відкриті стани (з розширенням), свої, кваліфіковані, відхилені, усі. */
function useLeadTabs(
  openStatuses: readonly string[],
): (ListTab & { id: LeadTabId })[] {
  const t = useDealsT()
  const { data: me } = useMe()
  return useMemo(() => {
    const byStatus: Record<Exclude<LeadTabId, "mine">, ListTab["filter"]> = {
      open: { status: [...openStatuses] },
      qualified: { status: "qualified" },
      disqualified: { status: "disqualified" },
      all: {},
    }
    const tabs: (ListTab & { id: LeadTabId })[] = Object.entries(byStatus).map(
      ([id, filter]) => ({
        id: id as LeadTabId,
        label: t(`leads.tabs.${id as LeadTabId}`),
        filter,
      }),
    )
    // Без профілю «Мої» показали б усі ліди під цим підписом: вкладки немає.
    if (me)
      tabs.splice(1, 0, {
        id: "mine",
        label: t("leads.tabs.mine"),
        filter: { [RESPONSIBLE_ID]: me.id },
      })
    return tabs
  }, [t, openStatuses, me])
}

function LeadList() {
  const t = useDealsT()
  const { extension } = useDealsModule()
  const [searchParams, setSearchParams] = useSearchParams()
  const statuses = useLeadStatuses()
  const sources = useLeadSources()
  const columns = useLeadColumns(statuses, sources)
  const { responsible } = useRecordFields()
  const source = useSourceFilter()
  const filters = useMemo(
    () => [source, responsible.filter],
    [source, responsible],
  )
  const openStatuses = useMemo(
    () => [...statuses.byId.keys()].filter(isOpenLeadStatus),
    [statuses.byId],
  )
  const tabs = useLeadTabs(openStatuses)
  const list = useExtendedList<Lead, LeadIds>(
    columns,
    filters,
    tabs,
    extension.leads,
    LOCKED_COLUMNS,
  )
  const report = useListReport({
    resource: LEADS,
    params: searchParams,
    onParamsChange: setSearchParams,
    defaults: LEAD_LIST_DEFAULTS,
    tabs: list.tabs,
    filters: list.filters,
  })
  return (
    <ListReport
      report={report}
      mode="pages"
      tabsLabel={t("leads.tabsLabel")}
      searchPlaceholder={t("leads.search")}
      tableLabel={t("leads.tableLabel")}
      columns={list.columns}
      isPinned={isPinned}
      countLabel={(count, value) => t("leads.count", { count, value })}
      empty={
        <PageState
          kind="empty"
          icon={SHELL_ICONS.leads}
          title={t("leads.empty.title")}
          description={t("leads.empty.description")}
        />
      }
    />
  )
}
