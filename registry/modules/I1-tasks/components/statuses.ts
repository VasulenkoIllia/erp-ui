import { useMemo } from "react"

import {
  useResolvedStatuses,
  type ResolvedStatuses,
  type StatusTone,
} from "@/lib/statuses"

import {
  PROJECT_STATUSES,
  TASK_STATUSES,
  type ProjectStatus,
  type TaskStatus,
} from "../contract"
import { useTasksModule } from "../module-context"
import { useTasksT } from "../use-tasks-t"

const TASK_TONES: Record<TaskStatus, StatusTone> = {
  todo: "info",
  in_progress: "warning",
  done: "success",
  cancelled: "neutral",
}

const PROJECT_TONES: Record<ProjectStatus, StatusTone> = {
  active: "success",
  on_hold: "warning",
  completed: "neutral",
}

/** Етапи задачі мовою інтерфейсу з етапами розширення проекту: колонки дошки й вибір у формі. */
export function useTaskStatuses(): ResolvedStatuses {
  const t = useTasksT()
  const { extension } = useTasksModule()
  const statuses = useMemo(
    () =>
      TASK_STATUSES.map((id) => ({
        id,
        label: t(`task.statuses.${id}`),
        tone: TASK_TONES[id],
      })),
    [t],
  )
  return useResolvedStatuses(statuses, extension.tasks?.statuses)
}

/** Статуси проекту мовою інтерфейсу зі статусами розширення: вкладки списку й вибір у формі. */
export function useProjectStatuses(): ResolvedStatuses {
  const t = useTasksT()
  const { extension } = useTasksModule()
  const statuses = useMemo(
    () =>
      PROJECT_STATUSES.map((id) => ({
        id,
        label: t(`project.statuses.${id}`),
        tone: PROJECT_TONES[id],
      })),
    [t],
  )
  return useResolvedStatuses(statuses, extension.projects?.statuses)
}
