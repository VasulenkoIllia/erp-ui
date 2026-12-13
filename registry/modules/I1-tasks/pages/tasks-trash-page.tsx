import { z } from "zod"

import { TrashPage } from "@/components/templates/trash-page"
import { useFormat } from "@/lib/format"

import { PROJECTS, TASKS } from "../contract"
import { useTasksModule } from "../module-context"
import { useTasksT } from "../use-tasks-t"

/** Що кошик бере з рядка списку задач: назва й строк. */
const taskTrashSchema = z.object({
  title: z.string(),
  dueDate: z.string().nullable().optional(),
})

/** Що кошик бере з рядка списку проектів: назва й строк. */
const projectTrashSchema = z.object({
  name: z.string(),
  dueDate: z.string().nullable().optional(),
})

/** Кошик задач (PF16, ADR-0095): назва, під нею строк; чужі особисті задачі сервер не показує. */
export function TasksTrashPage() {
  const t = useTasksT()
  const format = useFormat()
  const { paths } = useTasksModule()
  return (
    <TrashPage
      resource={TASKS}
      schema={taskTrashSchema}
      rowLabel={(task) => task.title}
      rowDescription={(task) =>
        task.dueDate ? format.date(task.dueDate, "date") : undefined
      }
      recordHref={paths.task}
      listTitle={t("tasks.title")}
      listPath={paths.tasks}
      backLabel={t("task.back")}
    />
  )
}

/** Кошик проектів (PF16, ADR-0095): назва, під нею строк. */
export function ProjectsTrashPage() {
  const t = useTasksT()
  const format = useFormat()
  const { paths } = useTasksModule()
  return (
    <TrashPage
      resource={PROJECTS}
      schema={projectTrashSchema}
      rowLabel={(project) => project.name}
      rowDescription={(project) =>
        project.dueDate ? format.date(project.dueDate, "date") : undefined
      }
      recordHref={paths.project}
      listTitle={t("projects.title")}
      listPath={paths.projects}
      backLabel={t("project.back")}
    />
  )
}
