import type { CalendarDate } from "@/lib/dates"
import { useFormat } from "@/lib/format"
import { cn } from "@/lib/utils"

import { isOpenTaskStatus, type Task } from "../contract"
import { useTasksT } from "../use-tasks-t"

/** Строк минув, а задача ще в роботі: день компанії, а не людини (ADR-0112). */
const isTaskOverdue = (
  task: Pick<Task, "dueDate" | "status">,
  today: CalendarDate | null,
) =>
  today !== null &&
  task.dueDate !== null &&
  isOpenTaskStatus(task.status) &&
  task.dueDate < today

/**
 * Строк задачі чи проекту: дата, а для задачі в роботі — «Прострочено» словом і кольором (колір не
 * єдина ознака, SPEC §10) чи «Сьогодні». Без строку — «Без строку» приглушено. «Сьогодні» компанії
 * (`useCompanyToday`) таблиця й шапка картки беруть один раз, а картка дошки — сама: дошка мемоїзує її
 * вміст за записом.
 */
export function DueDate({
  dueDate,
  status,
  today = null,
  className,
}: {
  dueDate: CalendarDate | null
  /** Етап задачі: без нього (проект) — лише дата. */
  status?: string
  /** День компанії (ADR-0112): без нього — лише дата, без «Прострочено» й «Сьогодні». */
  today?: CalendarDate | null
  className?: string
}) {
  const t = useTasksT()
  const format = useFormat()
  if (dueDate === null)
    return (
      <span className={cn("text-muted-foreground", className)}>
        {t("due.none")}
      </span>
    )
  const isOverdue =
    status !== undefined && isTaskOverdue({ dueDate, status }, today)
  const isToday =
    status !== undefined && isOpenTaskStatus(status) && dueDate === today
  return (
    <span
      className={cn(
        "tabular-nums",
        isOverdue && "font-medium text-destructive-foreground",
        className,
      )}
    >
      {format.date(dueDate, "date")}
      {isOverdue || isToday ? (
        <>
          {" "}
          <span aria-hidden>·</span>{" "}
          <span className="whitespace-nowrap">
            {t(isOverdue ? "due.overdue" : "due.today")}
          </span>
        </>
      ) : null}
    </span>
  )
}
