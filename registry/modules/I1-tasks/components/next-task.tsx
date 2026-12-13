import { useCallback, useRef } from "react"
import { toast } from "sonner"

import { RecordLink } from "@/components/erp/record-link"
import { useCompanyToday } from "@/hooks/use-company-today"
import { useFormat } from "@/lib/format"
import { periodLockToday } from "@/lib/period-lock"
import { RecordLabel } from "@/lib/record-label"

import { TASKS, type Task } from "../contract"
import { useTasksModule } from "../module-context"
import { nextTaskDueDate } from "../next-task-rules"
import { useTasksT } from "../use-tasks-t"

/** Одне сповіщення на кілька закриттів поспіль (група карток на дошці): лічильник замість черги. */
const NEXT_TASK_TOAST = "tasks-next-created"

/**
 * Наступна задача повтору (ADR-0115): сервер створив її, коли задачу закрили, і відповідь має `nextTaskId`.
 * Людина чує «Наступна задача на <дата>». Списки перечитує той, хто зберіг: форма й дошка роблять це самі.
 */
export function useAnnounceNextTask() {
  const t = useTasksT()
  const format = useFormat()
  const { timeZone } = useCompanyToday()
  const shown = useRef(0)
  return useCallback(
    (before: Task | undefined, saved: Task) => {
      if (!saved.nextTaskId || saved.nextTaskId === before?.nextTaskId) return
      shown.current += 1
      // Дата — тим самим розрахунком, що й на сервері, і з днем у мить відповіді: без ще одного запиту.
      const dueDate = saved.recurrence
        ? nextTaskDueDate(
            saved.recurrence,
            saved.dueDate,
            periodLockToday(timeZone),
          )
        : null
      const single = dueDate
        ? t("task.nextCreated", { date: format.date(dueDate, "date") })
        : t("task.nextCreatedUndated")
      const reset = () => {
        shown.current = 0
      }
      toast.success(
        shown.current > 1
          ? t("task.nextCreatedMany", { total: shown.current })
          : single,
        { id: NEXT_TASK_TOAST, onDismiss: reset, onAutoClose: reset },
      )
    },
    [t, format, timeZone],
  )
}

/** Посилання на наступну задачу в шапці картки закритої: назва з сервера. */
export function NextTaskLink({ id }: { id: string }) {
  const { paths, preload } = useTasksModule()
  return (
    <RecordLink to={paths.task(id)} preload={preload}>
      <RecordLabel resource={TASKS} id={id} labelField="title" />
    </RecordLink>
  )
}
