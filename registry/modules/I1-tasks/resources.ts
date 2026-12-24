/**
 * Ресурси модуля I1 без схем: їх бере точка входу (`index.ts`) для прав, журналу аудиту, токенів API
 * й панелі розробника, не тягнучи zod і схеми контракту в перший екран застосунку.
 */
import type { ModuleResourceWithActions } from "@/lib/module-core"

export const PROJECTS = "projects"
export const TASKS = "tasks"

export type TasksResource = ModuleResourceWithActions

const CRUD = ["read", "create", "update", "delete"] as const

export const TASKS_RESOURCES: readonly TasksResource[] = [
  {
    name: TASKS,
    label: { uk: "Задачі", en: "Tasks", ru: "Задачи", de: "Aufgaben" },
    actions: CRUD,
  },
  {
    name: PROJECTS,
    label: { uk: "Проекти", en: "Projects", ru: "Проекты", de: "Projekte" },
    actions: CRUD,
  },
]
