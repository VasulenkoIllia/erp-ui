import { FlagIcon, RepeatIcon } from "lucide-react"
import { useMemo } from "react"

import { usePinColumn } from "@/components/erp/pin-toggle"
import { RecordLink } from "@/components/erp/record-link"
import { StatusBadge } from "@/components/erp/status-badge"
import { Badge } from "@/components/ui/badge"
import { useCompanyToday } from "@/hooks/use-company-today"
import type { DataTableColumn } from "@/lib/data-table-core"
import type { ResolvedStatuses } from "@/lib/statuses"

import { isPersonalTask, isRecurringTask, TASKS, type Task } from "../contract"
import type { TaskColumnId } from "../extension"
import { useTasksModule } from "../module-context"
import { useTasksT } from "../use-tasks-t"
import { DueDate } from "./due-date"
import { useRecordFields } from "./record-fields"

type TaskColumn = DataTableColumn<Task> & { id: TaskColumnId }

export const taskTitle = (task: Task) => task.title

/**
 * Назва задачі-посилання на картку й позначки словом: «Особиста» (без проекту), «Віха» й «Повтор»
 * (ADR-0115). Значок лише поруч зі словом: колір і форма не єдина ознака.
 */
export function TaskTitle({
  task,
  fromList,
}: {
  task: Task
  fromList?: boolean
}) {
  const t = useTasksT()
  const { paths, preload } = useTasksModule()
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <RecordLink
        to={paths.task(task.id)}
        preload={preload}
        fromList={fromList}
      >
        {task.title}
      </RecordLink>
      {isPersonalTask(task) ? (
        <Badge variant="outline">{t("task.personal")}</Badge>
      ) : null}
      {task.milestone ? (
        <Badge variant="outline">
          <FlagIcon aria-hidden />
          {t("task.milestone")}
        </Badge>
      ) : null}
      {isRecurringTask(task) ? (
        <Badge variant="outline">
          <RepeatIcon aria-hidden />
          {t("task.recurring")}
        </Badge>
      ) : null}
    </span>
  )
}

/**
 * Колонки таблиці задач: закріплення, назва-посилання, етап, проект, відповідальний, строк; на
 * телефоні — картки з назвою. Ключі — `TaskColumnId`.
 */
export function useTaskColumns(
  statuses: ResolvedStatuses,
): readonly TaskColumn[] {
  const t = useTasksT()
  const { today } = useCompanyToday()
  const { project, responsible } = useRecordFields()
  const pin = usePinColumn<Task>({ resource: TASKS, name: taskTitle })
  return useMemo(
    () => [
      { ...pin, id: "pin" },
      {
        id: "title",
        header: t("tasks.columns.title"),
        cell: (task) => <TaskTitle task={task} fromList />,
        sortField: "title",
        minWidth: 14,
        grow: 3,
        sticky: true,
        card: "title",
      },
      {
        id: "status",
        header: t("tasks.columns.status"),
        cell: (task) => (
          <StatusBadge status={statuses.byId.get(task.status) ?? task.status} />
        ),
        minWidth: 9,
        card: "badge",
      },
      project.column,
      responsible.column,
      {
        id: "dueDate",
        header: t("tasks.columns.dueDate"),
        cell: (task) => (
          <DueDate dueDate={task.dueDate} status={task.status} today={today} />
        ),
        sortField: "dueDate",
        minWidth: 9,
      },
    ],
    [t, today, pin, statuses, project, responsible],
  )
}
