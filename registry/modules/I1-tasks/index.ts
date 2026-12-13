/**
 * Модуль I1 «Проекти й задачі» (SPEC §14, §17; ADR-0020, ADR-0114) — точка входу.
 *
 *   const tasksModule = createTasksModule({ basePath: "/work", extension: tasksExtension })
 *   <Routes>{tasksModule.routes.map(…)}</Routes>  // чи useRoutes(tasksModule.routes)
 *
 * Фабрика повертає маршрути React Router зі сторінками модуля (лінивими чанками, `Suspense` і межа
 * помилок — у застосунку), пункти навігації, ресурси для прав і моків і `preload` за адресою. Файли
 * модуля в проекті не правляться: зміни під клієнта — у файлі розширення (`src/extensions/I1-tasks.ts`).
 * Моки — окремо, `./mocks` (`createTasksMocks`), щоб MSW не потрапив у застосунок.
 */
import { MODULE_ICONS, SHELL_ICONS } from "@/lib/icons"
import { lazyWithPreload, type PreloadableComponent } from "@/lib/lazy"
import { createModule, type ErpModule, type ModuleNavItem } from "@/lib/module"

import type { TasksExtension } from "./extension"
import {
  TasksModuleContext,
  tasksPaths,
  type TasksPaths,
} from "./module-context"
import {
  PROJECTS,
  TASKS,
  TASKS_RESOURCES,
  type TasksResource,
} from "./resources"

export type {
  ProjectActionId,
  ProjectColumnId,
  ProjectFieldId,
  ProjectFilterId,
  ProjectFormFieldId,
  ProjectListExtension,
  ProjectSectionId,
  ProjectTabId,
  TaskActionId,
  TaskColumnId,
  TaskFieldId,
  TaskFilterId,
  TaskFormFieldId,
  TaskListExtension,
  TasksExtension,
  TaskSectionId,
  TasksMessages,
  TasksMockExtension,
  TaskTabId,
} from "./extension"
export type { TasksPaths } from "./module-context"
export type { TasksResource } from "./resources"
// Типи для файлу розширення й компонентів слотів проекту: не з внутрішніх файлів модуля.
export type { Project, Task } from "./contract"
export type { ExtensionField } from "@/lib/extension-fields"

export const TASKS_MODULE_ID = "I1"

export type TasksNavItem = ModuleNavItem

export type TasksModule = ErpModule<
  typeof TASKS_MODULE_ID,
  TasksPaths,
  TasksNavItem,
  TasksResource
>

export interface TasksModuleOptions {
  /** Початок адрес модуля: `""` — `/tasks`, `/projects`; `"/work"` — `/work/tasks`. */
  readonly basePath?: string
  /** Розширення проекту (ADR-0020). */
  readonly extension?: TasksExtension
}

const PAGES = {
  tasks: lazyWithPreload(() =>
    import("./pages/tasks-list-page").then((m) => m.TasksListPage),
  ),
  task: lazyWithPreload(() =>
    import("./pages/task-page").then((m) => m.TaskPage),
  ),
  projects: lazyWithPreload(() =>
    import("./pages/projects-list-page").then((m) => m.ProjectsListPage),
  ),
  project: lazyWithPreload(() =>
    import("./pages/project-page").then((m) => m.ProjectPage),
  ),
  tasksTrash: lazyWithPreload(() =>
    import("./pages/tasks-trash-page").then((m) => m.TasksTrashPage),
  ),
  projectsTrash: lazyWithPreload(() =>
    import("./pages/tasks-trash-page").then((m) => m.ProjectsTrashPage),
  ),
} satisfies Record<string, PreloadableComponent<object>>

const NO_EXTENSION: TasksExtension = {}

export function createTasksModule({
  basePath = "",
  extension = NO_EXTENSION,
}: TasksModuleOptions = {}): TasksModule {
  const paths = tasksPaths(basePath)
  return createModule({
    id: TASKS_MODULE_ID,
    basePath,
    paths,
    pages: [
      { path: paths.tasks, page: PAGES.tasks },
      { path: paths.tasksTrash, page: PAGES.tasksTrash },
      { path: `${paths.tasks}/:id`, page: PAGES.task },
      { path: paths.projects, page: PAGES.projects },
      { path: paths.projectsTrash, page: PAGES.projectsTrash },
      { path: `${paths.projects}/:id`, page: PAGES.project },
    ],
    // Адреса самого модуля (`/work`) — список задач.
    home: paths.tasks,
    nav: [
      {
        id: "I1-tasks",
        label: { uk: "Задачі", en: "Tasks", ru: "Задачи", de: "Aufgaben" },
        href: paths.tasks,
        icon: SHELL_ICONS.tasks,
        access: { resource: TASKS, action: "read" },
      },
      {
        id: "I1-projects",
        label: {
          uk: "Проекти",
          en: "Projects",
          ru: "Проекты",
          de: "Projekte",
        },
        href: paths.projects,
        icon: MODULE_ICONS.I1,
        access: { resource: PROJECTS, action: "read" },
      },
    ],
    resources: TASKS_RESOURCES,
    context: TasksModuleContext,
    value: { extension, paths },
  })
}
