import { useNavigate } from "react-router"
import { toast } from "sonner"

import { useMe } from "@/hooks/use-me"
import { permissionScope } from "@/lib/roles"

import {
  isTaskVisibleTo,
  PROJECTS,
  TASKS,
  type Project,
  type Task,
} from "../contract"
import { useTasksT } from "../use-tasks-t"

/**
 * Чи лишився збережений запис людині видимим (ADR-0039, ADR-0114): задачу передали колезі, особисту
 * створили на колегу чи вивели з проекту на чужу людину, проект на `read:own` передали. Невидимий —
 * сповіщення й `true`: картки людині не відкрити.
 */
export function useAnnounceHidden() {
  const t = useTasksT()
  const { data: me } = useMe()
  const scopeOf = (resource: string) =>
    me ? permissionScope(me.permissions, resource, "read") : null
  return {
    // Профілю немає (вантажиться чи збій) — не знаємо, тож і не кажемо, що запис передали.
    task: (saved: Task) => {
      if (!me) return false
      const isHidden = !isTaskVisibleTo(saved, me.id, scopeOf(TASKS))
      if (isHidden) toast.info(t("task.transferred"))
      return isHidden
    },
    project: (saved: Project) => {
      if (!me) return false
      const isHidden =
        scopeOf(PROJECTS) === "own" &&
        saved.responsibleId !== undefined &&
        saved.responsibleId !== me.id
      if (isHidden) toast.info(t("project.transferred"))
      return isHidden
    },
  }
}

/** Після збереження на картці: невидимий запис — до списку, а не «не знайдено». */
export function useLeaveIfHidden() {
  const announce = useAnnounceHidden()
  const navigate = useNavigate()
  return {
    task: (saved: Task, listPath: string) => {
      if (announce.task(saved)) void navigate(listPath)
    },
    project: (saved: Project, listPath: string) => {
      if (announce.project(saved)) void navigate(listPath)
    },
  }
}
