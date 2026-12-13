import { useDataProvider } from "@/lib/ra-core"
import { useCallback, useMemo } from "react"

import { Board, type BoardColumn } from "@/components/templates/board"
import type { ListReportContentProps } from "@/components/templates/list-report"
import { useCompanyToday } from "@/hooks/use-company-today"
import type { ListFilter } from "@/lib/list-state"
import { RecordLabel } from "@/lib/record-label"

import {
  isPersonalTask,
  NO_PROJECT,
  PROJECT_ID,
  PROJECTS,
  TASKS,
  type Task,
} from "../contract"
import { useTasksT } from "../use-tasks-t"
import { DueDate } from "./due-date"
import { useAnnounceNextTask } from "./next-task"
import { useTaskStatuses } from "./statuses"
import { TaskTitle } from "./task-columns"

/** Колонка, згорнута, поки людина не вибрала свого: скасовані задачі рідко потрібні. */
const COLLAPSED_STATUSES: readonly string[] = ["cancelled"]

/**
 * Проект нової задачі (швидке створення на дошці, «Створити задачу» над списком): той, за яким
 * відфільтровано список, якщо він один; без нього чи з кількома — `null`, особиста задача (ADR-0114).
 */
export function projectOfFilter(filter: ListFilter): string | null {
  const raw = filter[PROJECT_ID]
  const value = Array.isArray(raw) && raw.length === 1 ? raw[0] : raw
  return typeof value === "string" && value !== "" && value !== NO_PROJECT
    ? value
    : null
}

/**
 * Подання «Дошка» списку задач (UI07, ADR-0100, ADR-0103): колонки — етапи задачі з етапами
 * розширення, «Скасовано» згорнута; перенесення — зміна етапу з версією (409 — картку змінив інший),
 * швидке створення в колонці — назва, етап колонки й проект із фільтра списку. Задача з повтором, яку
 * перенесли в «Готово» чи «Скасовано», — сповіщення про наступну задачу від сервера (ADR-0115).
 */
export function TaskBoard(props: ListReportContentProps) {
  const t = useTasksT()
  const statuses = useTaskStatuses()
  const columns = useMemo<BoardColumn[]>(
    () =>
      statuses.options.map((status) => ({
        id: status.id,
        label: status.label,
        collapsed: COLLAPSED_STATUSES.includes(status.id),
      })),
    [statuses.options],
  )
  const projectId = projectOfFilter(props.filter)
  const quickCreate = useMemo(
    () => ({
      field: "title",
      label: t("tasks.quickCreateLabel"),
      values: () => ({ [PROJECT_ID]: projectId }),
    }),
    [t, projectId],
  )
  const countLabel = useCallback(
    (count: number, value: string) => t("tasks.count", { count, value }),
    [t],
  )
  const dataProvider = useDataProvider()
  const announceNext = useAnnounceNextTask()
  // Те саме перенесення, що в дошки без `move`: зміна етапу з версією; відповідь каже про наступну задачу.
  const move = useCallback(
    async (task: Task, status: string) => {
      const result = await dataProvider.update<Task>(TASKS, {
        id: task.id,
        data: { status },
        previousData: task,
      })
      announceNext(task, result.data)
      return result
    },
    [dataProvider, announceNext],
  )
  return (
    <Board<Task>
      {...props}
      field="status"
      columns={columns}
      cardLabel={(task) => task.title}
      renderCard={(task) => <TaskCard task={task} />}
      quickCreate={quickCreate}
      move={move}
      moveDenied={t("tasks.moveDenied")}
      countLabel={countLabel}
    />
  )
}

/**
 * Картка задачі на дошці: назва-посилання, проект, строк і відповідальний. «Сьогодні» компанії — хуком у
 * самій картці: дошка мемоїзує вміст картки за записом (ADR-0103), і день, переданий ззовні, картка б
 * не побачила, коли профіль компанії дозавантажиться.
 */
function TaskCard({ task }: { task: Task }) {
  const { today } = useCompanyToday()
  return (
    <>
      <p className="font-medium">
        <TaskTitle task={task} fromList />
      </p>
      {isPersonalTask(task) || !task.projectId ? null : (
        <p className="text-muted-foreground">
          <RecordLabel
            resource={PROJECTS}
            id={task.projectId}
            labelField="name"
          />
        </p>
      )}
      <p>
        <DueDate dueDate={task.dueDate} status={task.status} today={today} />
      </p>
      {task.responsibleId ? (
        <p className="text-muted-foreground">
          <RecordLabel
            resource="users"
            id={task.responsibleId}
            labelField="name"
          />
        </p>
      ) : null}
    </>
  )
}
