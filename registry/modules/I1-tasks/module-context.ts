import { createModuleContext, type ModuleContextValue } from "@/lib/module"

import type { TasksExtension } from "./extension"

/** Адреси сторінок модуля від `basePath` фабрики. */
export interface TasksPaths {
  readonly tasks: string
  /** Кошик задач (PF16, ADR-0095). */
  readonly tasksTrash: string
  readonly task: (id: string) => string
  readonly projects: string
  readonly projectsTrash: string
  readonly project: (id: string) => string
  /** Задачі проекту — список із фільтром за проектом. */
  readonly projectTasks: (id: string) => string
}

export function tasksPaths(basePath: string): TasksPaths {
  const base = basePath.replace(/\/+$/, "")
  const tasks = `${base}/tasks`
  return {
    tasks,
    tasksTrash: `${tasks}/trash`,
    task: (id) => `${tasks}/${encodeURIComponent(id)}`,
    projects: `${base}/projects`,
    projectsTrash: `${base}/projects/trash`,
    project: (id) => `${base}/projects/${encodeURIComponent(id)}`,
    projectTasks: (id) =>
      `${tasks}?${new URLSearchParams({ tab: "all", projectId: id }).toString()}`,
  }
}

export type TasksModuleContextValue = ModuleContextValue<
  TasksExtension,
  TasksPaths
>

/** Розширення й адреси для сторінок модуля: їх дає фабрика в маршрутах. */
export const [TasksModuleContext, useTasksModule] =
  createModuleContext<TasksModuleContextValue>("I1-tasks", "createTasksModule")
