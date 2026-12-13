import {
  LazyFormDialog,
  usePreloadForm as usePreloadChunk,
} from "@/components/erp/lazy-form-dialog"
import { lazyWithPreload } from "@/lib/lazy"

import { PROJECTS, TASKS } from "../contract"
import { useTasksT } from "../use-tasks-t"
import type { ProjectFormDialogProps } from "./project-form"
import type { TaskFormDialogProps } from "./task-form"

// Форми тягнуть react-hook-form, резолвер zod, редактор повтору й поля вводу: окремими чанками, а не в сторінці
// списку чи картки (ADR-0026, ADR-0116).
const TaskForm = lazyWithPreload(() =>
  import("./task-form").then((m) => m.TaskFormDialog),
)
const ProjectForm = lazyWithPreload(() =>
  import("./project-form").then((m) => m.ProjectFormDialog),
)

const FORMS = {
  task: { component: TaskForm, resource: TASKS },
  project: { component: ProjectForm, resource: PROJECTS },
} as const

/** Чанк форми — коли браузер вільний і людина має право на дію: перше відкриття не чекає на мережу. */
export function usePreloadForm(
  form: keyof typeof FORMS,
  action: "create" | "update",
) {
  const { component, resource } = FORMS[form]
  usePreloadChunk(component, { resource, action })
}

/** Діалог змонтований, лише поки відкритий: `{editing ? <TaskFormDialog … /> : null}`. */
export function TaskFormDialog(props: TaskFormDialogProps) {
  const t = useTasksT()
  return (
    <LazyFormDialog
      title={t(props.task ? "task.form.editTitle" : "task.form.createTitle")}
      onClose={props.onClose}
      finalFocus={props.finalFocus}
    >
      <TaskForm {...props} />
    </LazyFormDialog>
  )
}

/** Діалог змонтований, лише поки відкритий: `{editing ? <ProjectFormDialog … /> : null}`. */
export function ProjectFormDialog(props: ProjectFormDialogProps) {
  const t = useTasksT()
  return (
    <LazyFormDialog
      title={t(
        props.project ? "project.form.editTitle" : "project.form.createTitle",
      )}
      onClose={props.onClose}
      finalFocus={props.finalFocus}
    >
      <ProjectForm {...props} />
    </LazyFormDialog>
  )
}
