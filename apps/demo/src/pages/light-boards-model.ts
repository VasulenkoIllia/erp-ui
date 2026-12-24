import { useCallback, useState } from "react"

import type { KanbanColumnsEdit } from "@/registry/erp/kanban"
import type { CalendarEvent } from "@/registry/lib/calendar-events"
import { addDays, instantIn, todayIn } from "@/registry/lib/dates"
import { moveItem } from "@/registry/lib/reorder"
import type { RequestFailure } from "@/registry/lib/request-failure"
import { useDemoTranslation } from "@/i18n"
import { ukLightBoardsPage } from "@/i18n/pages"

export const useLightBoardsT = () =>
  useDemoTranslation([ukLightBoardsPage], { keyPrefix: "lightBoardsPage" }).t

/** Демо-сервер проекту (ADR-0122): колонки й картки — у сторінці, без моків і шару даних кіта. */
const SERVER_DELAY_MS = 500
const wait = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, SERVER_DELAY_MS)
  })

/** Як «сервер» відповідає на зміну дошки. */
export const SERVER_MODES = ["works", "offline", "message"] as const
export type ServerMode = (typeof SERVER_MODES)[number]

export interface TaskCard {
  id: string
  title: string
  column: string
}

export interface TaskColumn {
  id: string
  label: string
}

export interface ServerBoard {
  columns: readonly TaskColumn[]
  cards: readonly TaskCard[]
}

export const TASK_BOARD: ServerBoard = {
  columns: [
    { id: "new", label: "Нові" },
    { id: "doing", label: "У роботі" },
    { id: "review", label: "На перевірці" },
    { id: "done", label: "Готово" },
  ],
  cards: [
    { id: "t-1", title: "Узгодити макет вивіски", column: "new" },
    { id: "t-2", title: "Замовити тканину", column: "new" },
    { id: "t-3", title: "Зателефонувати постачальнику", column: "new" },
    { id: "t-4", title: "Підготувати кошторис", column: "doing" },
    { id: "t-5", title: "Перевірити залишки", column: "doing" },
    { id: "t-6", title: "Звірка з бухгалтерією", column: "review" },
    { id: "t-7", title: "Оновити прайс", column: "done" },
  ],
}

export const EMPTY_BOARD: ServerBoard = { columns: [], cards: [] }

/** Дошка на «сервері»: кожна дія чекає відповіді й міняє дані лише після неї. */
export function useServerBoard(
  initial: ServerBoard,
  mode: ServerMode,
  limitText: string,
) {
  const [board, setBoard] = useState(initial)
  const send = useCallback(
    async (
      change: (current: ServerBoard) => ServerBoard,
    ): Promise<RequestFailure | undefined> => {
      await wait()
      // Збій мережі — як у `fetch`: кинута `TypeError`.
      if (mode === "offline") throw new TypeError("Failed to fetch")
      if (mode === "message") return { kind: "message", message: limitText }
      setBoard(change)
      return undefined
    },
    [mode, limitText],
  )
  const columnsEdit: KanbanColumnsEdit = {
    onAdd: (label) =>
      send((current) => ({
        ...current,
        columns: [...current.columns, { id: crypto.randomUUID(), label }],
      })),
    onRename: (id, label) =>
      send((current) => ({
        ...current,
        columns: current.columns.map((column) =>
          column.id === id ? { ...column, label } : column,
        ),
      })),
    onMove: (id, index) =>
      send((current) => ({
        ...current,
        columns: moveItem(
          current.columns,
          current.columns.findIndex((column) => column.id === id),
          index,
        ),
      })),
    onDelete: (id, moveTo) =>
      send((current) => ({
        columns: current.columns.filter((column) => column.id !== id),
        cards: current.cards.map((card) =>
          card.column === id ? { ...card, column: moveTo } : card,
        ),
      })),
  }
  const moveCard = (id: string, column: string) =>
    send((current) => ({
      ...current,
      cards: current.cards.map((card) =>
        card.id === id ? { ...card, column } : card,
      ),
    }))
  const addCard = (title: string, column: string) =>
    send((current) => ({
      ...current,
      cards: [...current.cards, { id: crypto.randomUUID(), title, column }],
    }))
  return { board, columnsEdit, moveCard, addCard }
}

/** Пояс демо: як у налаштуваннях проекту, а не пристрою. */
export const TIME_ZONE = "Europe/Kyiv"

export interface NewMeeting {
  title: string
  date: string
  /** Порожньо — на весь день. */
  time: string
}

const MEETING_MS = 60 * 60 * 1000

/** Значення форми → подія календаря: година за замовчуванням або весь день. */
export function toMeeting({ title, date, time }: NewMeeting): CalendarEvent {
  const id = crypto.randomUUID()
  if (!time) return { id, title, start: date, allDay: true }
  const start = instantIn(date, time, TIME_ZONE)
  return {
    id,
    title,
    start: start.toISOString(),
    end: new Date(start.getTime() + MEETING_MS).toISOString(),
  }
}

/** Зустрічей, щоб день місяця показав «ще N». */
const BUSY_DAY_MEETINGS = 6

export function demoMeetings(): CalendarEvent[] {
  const today = todayIn(TIME_ZONE)
  return [
    ...Array.from({ length: BUSY_DAY_MEETINGS }, (_, index) =>
      toMeeting({
        title: `Співбесіда ${String(index + 1)}`,
        date: addDays(today, 8),
        time: `${String(index + 10)}:00`,
      }),
    ),
    toMeeting({ title: "Планування тижня", date: today, time: "09:00" }),
    toMeeting({
      title: "Зустріч із клієнтом",
      date: addDays(today, 1),
      time: "14:00",
    }),
  ]
}
