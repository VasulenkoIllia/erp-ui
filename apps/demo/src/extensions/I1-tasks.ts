import type { TasksExtension } from "@/registry/modules/I1-tasks"

import { timelineModule } from "@/timeline-module"

/**
 * Розширення модуля I1 «Проекти й задачі» під клієнта (ADR-0020) — так виглядає файл проекту
 * `src/extensions/I1-tasks.ts`: стрічка запису модуля N1 на картках задачі й проекту замість «Історії»
 * (ADR-0054). Решта — як у модулі.
 */
export const tasksExtension: TasksExtension = {
  tasks: { aside: timelineModule.aside },
  projects: { aside: timelineModule.aside },
}
