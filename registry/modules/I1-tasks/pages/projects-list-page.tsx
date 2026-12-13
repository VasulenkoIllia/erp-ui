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
} from "@/components/templates/list-report"
import { useExtendedList } from "@/hooks/use-extended-list"
import { usePageHeading } from "@/hooks/use-page-heading"
import { MODULE_ICONS } from "@/lib/icons"
import type { ListDefaults } from "@/lib/list-state"
import { isPinned } from "@/lib/pins"

import { ProjectFormDialog, usePreloadForm } from "../components/form-dialogs"
import { useProjectColumns } from "../components/project-columns"
import { useRecordFields } from "../components/record-fields"
import { useProjectStatuses } from "../components/statuses"
import { useAnnounceHidden } from "../components/visibility"
import { PROJECTS, type Project } from "../contract"
import type { ProjectColumnId, ProjectIds } from "../extension"
import { useTasksModule } from "../module-context"
import { useTasksT } from "../use-tasks-t"

/** Без параметрів в адресі: усі проекти за назвою. */
const PROJECT_LIST_DEFAULTS: ListDefaults = {
  tab: "all",
  sort: { field: "name", order: "ASC" },
  sortFields: ["name", "dueDate"],
}

const LOCKED_COLUMNS: readonly ProjectColumnId[] = ["name"]

/**
 * Список проектів на шаблоні List Report сторінками (SPEC §7; ADR-0022): вкладки «Усі» і статуси,
 * фільтр «Відповідальний», пошук за назвою, закріплення вгорі. «Створити проект» — форма в діалозі,
 * після створення — картка нового проекту.
 */
export function ProjectsListPage() {
  const t = useTasksT()
  const { paths, preload } = useTasksModule()
  const navigate = useNavigate()
  const announceHidden = useAnnounceHidden()
  const { isPending } = useAuthenticated()
  const heading = usePageHeading(t("projects.title"))
  const [isCreating, setCreating] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  usePreloadForm("project", "create")
  const actions: (ListReportAction & { id: "trash" | "create" })[] = [
    {
      id: "trash",
      node: (
        <TrashLink
          resource={PROJECTS}
          to={paths.projectsTrash}
          preload={preload}
        />
      ),
    },
    {
      id: "create",
      node: (
        <AccessButton
          resource={PROJECTS}
          action="create"
          icon="create"
          label={t("projects.create")}
          deniedReason={t("projects.createDenied")}
          variant="default"
          onClick={(event) => {
            opener.current = event.currentTarget
            setCreating(true)
          }}
        />
      ),
    },
  ]
  return (
    <div className="space-y-6">
      <PageHeader
        title={t("projects.title")}
        description={t("projects.lead")}
        headingRef={heading}
        actions={isPending ? undefined : actions}
      />
      {isPending ? <PageSkeleton rows={8} /> : <ProjectList />}
      {isCreating ? (
        <ProjectFormDialog
          finalFocus={opener}
          onClose={() => {
            setCreating(false)
          }}
          onSaved={(project) => {
            setCreating(false)
            if (!announceHidden.project(project))
              void navigate(paths.project(String(project.id)))
          }}
        />
      ) : null}
    </div>
  )
}

function ProjectList() {
  const t = useTasksT()
  const { extension } = useTasksModule()
  const [searchParams, setSearchParams] = useSearchParams()
  const statuses = useProjectStatuses()
  const columns = useProjectColumns(statuses)
  const { responsible } = useRecordFields()
  const filters = useMemo(() => [responsible.filter], [responsible])
  const tabs = useMemo(
    () => [
      { id: "all", label: t("projects.tabs.all"), filter: {} },
      ...statuses.options.map((status) => ({
        id: status.id,
        label: status.label,
        filter: { status: status.id },
      })),
    ],
    [t, statuses.options],
  )
  const list = useExtendedList<Project, ProjectIds>(
    columns,
    filters,
    tabs,
    extension.projects,
    LOCKED_COLUMNS,
  )
  const report = useListReport({
    resource: PROJECTS,
    params: searchParams,
    onParamsChange: setSearchParams,
    defaults: PROJECT_LIST_DEFAULTS,
    tabs: list.tabs,
    filters: list.filters,
  })
  return (
    <ListReport
      report={report}
      mode="pages"
      tabsLabel={t("projects.tabsLabel")}
      searchPlaceholder={t("projects.search")}
      tableLabel={t("projects.tableLabel")}
      columns={list.columns}
      isPinned={isPinned}
      countLabel={(count, value) => t("projects.count", { count, value })}
      empty={
        <PageState
          kind="empty"
          icon={MODULE_ICONS.I1}
          title={t("projects.empty.title")}
          description={t("projects.empty.description")}
        />
      }
    />
  )
}
