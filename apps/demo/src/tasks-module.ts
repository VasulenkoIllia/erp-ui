import { createTasksModule } from "@/registry/modules/I1-tasks"

import { tasksExtension } from "@/extensions/I1-tasks"
import { MODULE_ROUTES } from "@/router"

/**
 * Модуль I1 «Проекти й задачі» в демо на місці заглушки `/m/I1` (ADR-0114): фабрика з адресою й
 * розширенням проекту; маршрути й навігація — у `kit-modules.ts`, як і для інших модулів кіта.
 */
export const tasksModule = createTasksModule({
  basePath: MODULE_ROUTES.tasksModule,
  extension: tasksExtension,
})
