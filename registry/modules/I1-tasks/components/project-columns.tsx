import { useMemo } from "react"

import { usePinColumn } from "@/components/erp/pin-toggle"
import { RecordLink } from "@/components/erp/record-link"
import { StatusBadge } from "@/components/erp/status-badge"
import type { DataTableColumn } from "@/lib/data-table-core"
import type { ResolvedStatuses } from "@/lib/statuses"

import { PROJECTS, type Project } from "../contract"
import type { ProjectColumnId } from "../extension"
import { useTasksModule } from "../module-context"
import { useTasksT } from "../use-tasks-t"
import { DueDate } from "./due-date"
import { useRecordFields } from "./record-fields"

type ProjectColumn = DataTableColumn<Project> & { id: ProjectColumnId }

export const projectName = (project: Project) => project.name

/** Колонки списку проектів: закріплення, назва-посилання, статус, відповідальний, строк. */
export function useProjectColumns(
  statuses: ResolvedStatuses,
): readonly ProjectColumn[] {
  const t = useTasksT()
  const { paths, preload } = useTasksModule()
  const { responsible } = useRecordFields()
  const pin = usePinColumn<Project>({ resource: PROJECTS, name: projectName })
  return useMemo(
    () => [
      { ...pin, id: "pin" },
      {
        id: "name",
        header: t("projects.columns.name"),
        cell: (project) => (
          <RecordLink to={paths.project(project.id)} preload={preload} fromList>
            {project.name}
          </RecordLink>
        ),
        sortField: "name",
        minWidth: 14,
        grow: 3,
        sticky: true,
        card: "title",
      },
      {
        id: "status",
        header: t("projects.columns.status"),
        cell: (project) => (
          <StatusBadge
            status={statuses.byId.get(project.status) ?? project.status}
          />
        ),
        minWidth: 9,
        card: "badge",
      },
      responsible.column,
      {
        id: "dueDate",
        header: t("projects.columns.dueDate"),
        cell: (project) => <DueDate dueDate={project.dueDate} />,
        sortField: "dueDate",
        minWidth: 9,
      },
    ],
    [t, pin, paths, preload, statuses, responsible],
  )
}
