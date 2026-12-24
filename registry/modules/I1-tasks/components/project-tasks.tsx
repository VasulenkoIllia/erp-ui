import { keepPreviousData } from "@tanstack/react-query"
import { useGetList } from "@/lib/ra-core"
import { useMemo, useState } from "react"
import { Link } from "react-router"

import { DataTable } from "@/components/erp/data-table"
import { PageState } from "@/components/erp/page-state"
import { buttonVariants } from "@/components/ui/button"
import { useCompanyId } from "@/hooks/use-company"
import { companyScope } from "@/lib/company-scope"

import {
  MILESTONE,
  PROJECT_ID,
  TASKS,
  type Project,
  type Task,
} from "../contract"
import { useTasksModule } from "../module-context"
import { useTasksT } from "../use-tasks-t"
import { useTaskStatuses } from "./statuses"
import { useTaskColumns } from "./task-columns"

/** Задач проекту на сторінку картки: решта — у списку задач з фільтром за проектом. */
const PROJECT_TASKS_PAGE = 10
/** Найближчий строк першим: так видно, що горить. */
const BY_DUE_DATE = { field: "dueDate", order: "ASC" } as const

/**
 * Задачі проекту (`GET /tasks?projectId=<id>`) у картці проекту сторінками по 10: ті самі колонки, що
 * в списку задач (без закріплення). Секція монтується з карткою; «Усі задачі проекту» веде до списку з
 * фільтром, де є дошка. `milestones` — лише віхи проекту (`&milestone=true`, ADR-0115) для секції «Віхи».
 */
export function ProjectTasks({
  project,
  milestones = false,
}: {
  project: Project
  milestones?: boolean
}) {
  const t = useTasksT()
  const companyId = useCompanyId()
  const statuses = useTaskStatuses()
  const taskColumns = useTaskColumns(statuses)
  // Новий масив колонок перебудовує таблицю: лише коли змінились самі колонки.
  const columns = useMemo(
    () =>
      taskColumns.filter(
        (column) => column.id !== "pin" && column.id !== PROJECT_ID,
      ),
    [taskColumns],
  )
  const [page, setPage] = useState(1)
  const query = useGetList<Task>(
    TASKS,
    {
      pagination: { page, perPage: PROJECT_TASKS_PAGE },
      sort: BY_DUE_DATE,
      filter: {
        [PROJECT_ID]: project.id,
        ...(milestones ? { [MILESTONE]: true } : {}),
      },
      meta: companyScope(companyId),
    },
    { placeholderData: keepPreviousData },
  )
  const reload = () => {
    void query.refetch()
  }
  return (
    <DataTable
      label={t(
        milestones
          ? "project.milestones.tableLabel"
          : "project.tasks.tableLabel",
        { name: project.name },
      )}
      columns={columns}
      getRowId={(task) => task.id}
      rows={query.data}
      pagination={{
        page,
        perPage: PROJECT_TASKS_PAGE,
        total: query.total ?? query.data?.length ?? 0,
        onPageChange: setPage,
      }}
      isPending={query.isPending}
      isRefreshing={query.isFetching && !query.isPending}
      error={query.error}
      onRetry={reload}
      onRefresh={reload}
      countLabel={(count, value) => t("tasks.count", { count, value })}
      empty={
        <PageState
          kind="empty"
          title={t(
            milestones ? "project.milestones.empty" : "project.tasks.empty",
          )}
        />
      }
    />
  )
}

/** «Усі задачі проекту» в заголовку секції: список задач з фільтром за проектом (там і дошка). */
export function ProjectTasksLink({ project }: { project: Project }) {
  const t = useTasksT()
  const { paths, preload } = useTasksModule()
  const to = paths.projectTasks(project.id)
  return (
    <Link
      to={to}
      className={buttonVariants({ variant: "outline", size: "sm" })}
      onPointerEnter={() => {
        preload(paths.tasks)
      }}
      onFocus={() => {
        preload(paths.tasks)
      }}
    >
      {t("project.tasks.all")}
    </Link>
  )
}
