import { useMemo } from "react"
import { Link } from "react-router"

import type { CalendarRenderLink } from "@/components/erp/event-calendar"
import type { ListReportContentProps } from "@/components/templates/list-report"
import {
  ListCalendar,
  type ListCalendarOptions,
} from "@/components/templates/list-calendar"

import type { Task } from "../contract"
import { useTasksModule } from "../module-context"
import { useTasksT } from "../use-tasks-t"

/** Строк задачі — день без часу: подія на весь день, період запиту — днями (ADR-0105). */
const TASK_CALENDAR_FIELDS = { start: "dueDate", isDateOnly: true } as const

/** «Відкрити» в меню події — посилання роутера; вміст підставляє пункт меню. */
const renderLink: CalendarRenderLink = (href) => <Link to={href} />

/**
 * Подання «Календар» списку задач (UI08; ADR-0105, ADR-0115): задача — подія на весь день строку, без кольорів;
 * задач без строку календар не показує. Перенесення мишею й «Перенести…» змінює строк з версією; ті самі
 * вкладки, фільтри й пошук, що в дошки й таблиці. Віха — «Віха: <назва>» словом.
 */
export function TaskCalendar(props: ListReportContentProps) {
  const t = useTasksT()
  const { paths } = useTasksModule()
  const options = useMemo<ListCalendarOptions<Task>>(
    () => ({
      fields: TASK_CALENDAR_FIELDS,
      title: (task) =>
        task.milestone
          ? t("task.milestoneTitle", { title: task.title })
          : task.title,
      href: (task) => paths.task(task.id),
      renderLink,
      moveDenied: t("tasks.moveDenied"),
      countLabel: (count, value) => t("tasks.count", { count, value }),
    }),
    [t, paths],
  )
  return <ListCalendar<Task> {...props} {...options} />
}
