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
import { LAYOUT_ICONS, SHELL_ICONS } from "@/lib/icons"
import type { ListDefaults, ListTab } from "@/lib/list-state"
import { isPinned } from "@/lib/pins"

import { TaskFormDialog, usePreloadForm } from "../components/form-dialogs"
import { useRecordFields } from "../components/record-fields"
import { useTaskStatuses } from "../components/statuses"
import { projectOfFilter, TaskBoard } from "../components/task-board"
import { TaskCalendar } from "../components/task-calendar"
import { useTaskColumns } from "../components/task-columns"
import { useAnnounceHidden } from "../components/visibility"
import {
  isOpenTaskStatus,
  NO_PROJECT,
  PROJECT_ID,
  RESPONSIBLE_ID,
  TASKS,
  type Task,
} from "../contract"
import type { TaskColumnId, TaskIds, TaskTabId } from "../extension"
import { useTasksModule } from "../module-context"
import { useTasksT } from "../use-tasks-t"

/** Без параметрів в адресі: відкриті задачі дошкою, найближчий строк першим. */
const TASK_LIST_DEFAULTS: Omit<ListDefaults, "layouts"> = {
  tab: "open",
  sort: { field: "dueDate", order: "ASC" },
  sortFields: ["dueDate", "title"],
}

/** Назва — заголовок картки на телефоні й посилання на картку: розширення її не ховає. */
const LOCKED_COLUMNS: readonly TaskColumnId[] = ["title"]

/**
 * Список задач на шаблоні List Report сторінками (SPEC §7; ADR-0022, ADR-0091): подання «Дошка» (етапи
 * колонками, UI07), «Таблиця» і «Календар» (строки, ADR-0115), вкладки «Відкриті», «Мої», «Особисті» (без
 * проекту, ADR-0114), «Усі», фільтри «Проект», «Відповідальний» і «Віха», пошук за назвою, закріплення вгорі. «Створити задачу» — форма в
 * діалозі (ADR-0026) з проектом із фільтра, після створення — картка нової задачі.
 */
export function TasksListPage() {
  const t = useTasksT()
  const { paths, preload } = useTasksModule()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const announceHidden = useAnnounceHidden()
  // Без сесії ra-core перенаправить на вхід і повернеться сюди після входу.
  const { isPending } = useAuthenticated()
  // Вкладка «Мої» фільтрує за `id` людини: поки профілю немає, список не просить чужих задач.
  const { isPending: isMePending } = useMe()
  const heading = usePageHeading(t("tasks.title"))
  const [isCreating, setCreating] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  usePreloadForm("task", "create")
  const actions: (ListReportAction & { id: "trash" | "create" })[] = [
    {
      id: "trash",
      node: (
        <TrashLink resource={TASKS} to={paths.tasksTrash} preload={preload} />
      ),
    },
    {
      id: "create",
      node: (
        <AccessButton
          resource={TASKS}
          action="create"
          icon="create"
          label={t("tasks.create")}
          deniedReason={t("tasks.createDenied")}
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
        title={t("tasks.title")}
        description={t("tasks.lead")}
        headingRef={heading}
        actions={isPending ? undefined : actions}
      />
      {isPending || isMePending ? <PageSkeleton rows={8} /> : <TaskList />}
      {isCreating ? (
        <TaskFormDialog
          projectId={projectOfFilter({
            // Вкладка «Особисті» сама задає «без проекту», як і для швидкого створення на дошці.
            [PROJECT_ID]:
              searchParams.get("tab") === "personal"
                ? NO_PROJECT
                : searchParams.getAll(PROJECT_ID),
          })}
          finalFocus={opener}
          onClose={() => {
            setCreating(false)
          }}
          onSaved={(task) => {
            setCreating(false)
            if (!announceHidden.task(task))
              void navigate(paths.task(String(task.id)))
          }}
        />
      ) : null}
    </div>
  )
}

/** Вкладки: відкриті етапи (з етапами розширення), свої, особисті, усі. */
function useTaskTabs(openStatuses: readonly string[]) {
  const t = useTasksT()
  const { data: me } = useMe()
  const myId = me?.id
  return useMemo(() => {
    const filters: Record<TaskTabId, ListTab["filter"]> = {
      open: { status: [...openStatuses] },
      mine: { [RESPONSIBLE_ID]: myId ?? "" },
      personal: { [PROJECT_ID]: NO_PROJECT },
      all: {},
    }
    // Без профілю (збій `/me`) вкладка «Мої» показала б усі задачі під цим підписом: її немає.
    const ids = (Object.keys(filters) as TaskTabId[]).filter(
      (id) => id !== "mine" || myId !== undefined,
    )
    return ids.map((id) => ({
      id,
      label: t(`tasks.tabs.${id}`),
      filter: filters[id],
    }))
  }, [t, openStatuses, myId])
}

function TaskList() {
  const t = useTasksT()
  const { extension } = useTasksModule()
  const [searchParams, setSearchParams] = useSearchParams()
  const statuses = useTaskStatuses()
  const columns = useTaskColumns(statuses)
  const { project, responsible, milestone } = useRecordFields()
  const filters = useMemo(
    () => [project.filter, responsible.filter, milestone.filter],
    [project, responsible, milestone],
  )
  // Усі відомі етапи, і сховані розширенням: їхні задачі лишаються у «Відкритих» (у таблиці; колонки
  // на дошці схований етап не має, щоб у нього не переносили).
  const openStatuses = useMemo(
    () => [...statuses.byId.keys()].filter((id) => isOpenTaskStatus(id)),
    [statuses.byId],
  )
  const tabs = useTaskTabs(openStatuses)
  const layouts = useMemo<ListReportLayout[]>(
    () => [
      {
        id: "board",
        label: t("tasks.layouts.board"),
        icon: LAYOUT_ICONS.board,
        component: TaskBoard,
      },
      {
        id: "table",
        label: t("tasks.layouts.table"),
        icon: LAYOUT_ICONS.table,
      },
      {
        id: "calendar",
        label: t("tasks.layouts.calendar"),
        icon: LAYOUT_ICONS.calendar,
        component: TaskCalendar,
      },
    ],
    [t],
  )
  const list = useExtendedList<Task, TaskIds>(
    columns,
    filters,
    tabs,
    extension.tasks,
    LOCKED_COLUMNS,
  )
  const report = useListReport({
    resource: TASKS,
    params: searchParams,
    onParamsChange: setSearchParams,
    defaults: TASK_LIST_DEFAULTS,
    tabs: list.tabs,
    filters: list.filters,
    layouts,
  })
  return (
    <ListReport
      report={report}
      mode="pages"
      tabsLabel={t("tasks.tabsLabel")}
      searchPlaceholder={t("tasks.search")}
      tableLabel={t("tasks.tableLabel")}
      columns={list.columns}
      isPinned={isPinned}
      countLabel={(count, value) => t("tasks.count", { count, value })}
      empty={
        <PageState
          kind="empty"
          icon={SHELL_ICONS.tasks}
          title={t("tasks.empty.title")}
          description={t("tasks.empty.description")}
        />
      }
    />
  )
}
