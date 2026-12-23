import * as React from "react"
import {
  draggable,
  dropTargetForElements,
} from "@atlaskit/pragmatic-drag-and-drop/element/adapter"

import { dropIndex } from "@/registry/lib/reorder"

/**
 * Частина erp/kanban: порядок колонок перетягуванням (ADR-0122). Ставиться разом з erp/kanban.
 *
 * - Тягнуть за назву колонки: поле швидкого створення й кнопки шапки лишаються звичайними. Кидають будь-де на
 *   дошці: місце визначає найближча шапка (і згорнутої колонки), риска показує, з якого боку колонка стане.
 * - Свої дані (`COLUMN_KEY`), окремі від картки: картка не стає колонкою, а колонка — карткою.
 * - Перетягування — додатковий спосіб: «Перемістити ліворуч» і «праворуч» — у меню колонки (WCAG 2.5.7).
 */

const COLUMN_KEY = "erp-ui:kanban-column"
/** Місце колонки в рядку шапок: за ним рахується, куди її кинуть. */
const SLOT = "[data-kanban-slot]"

interface KanbanColumnDrag {
  /** Дошка: `useId` компонента erp/kanban. */
  board: string
  id: string
}

export function columnDragOf(
  data: Record<string | symbol, unknown>,
  board: string,
): KanbanColumnDrag | undefined {
  const column = data[COLUMN_KEY]
  if (!column || typeof column !== "object") return undefined
  const drag = column as KanbanColumnDrag
  return drag.board === board ? drag : undefined
}

/** Назва колонки, за яку її тягнуть; `drag` — `undefined`, коли порядок не змінюють. */
export function useColumnDraggable(
  ref: React.RefObject<HTMLElement | null>,
  drag: KanbanColumnDrag | undefined,
) {
  const { board, id } = drag ?? {}
  React.useEffect(() => {
    const element = ref.current
    if (!element || board === undefined) return
    const slot = element.closest(SLOT)
    const cleanup = draggable({
      element,
      getInitialData: () => ({ [COLUMN_KEY]: { board, id } }),
      onDragStart: () => {
        slot?.setAttribute("data-dragging", "")
      },
      onDrop: () => {
        slot?.removeAttribute("data-dragging")
      },
    })
    return () => {
      slot?.removeAttribute("data-dragging")
      cleanup()
    }
  }, [ref, board, id])
}

interface ColumnPlace {
  slot: HTMLElement
  index: number
  edge: "before" | "after"
}

/** Найближча до курсора шапка й бік, з якого стане колонка. */
export function columnPlaceAt(
  slots: readonly HTMLElement[],
  x: number,
): ColumnPlace | undefined {
  let best: (ColumnPlace & { distance: number }) | undefined
  slots.forEach((slot, index) => {
    const { left, right, width } = slot.getBoundingClientRect()
    const distance = Math.max(left - x, x - right, 0)
    if (best && best.distance <= distance) return
    const edge = x < left + width / 2 ? "before" : "after"
    best = { slot, index, edge, distance }
  })
  return best
}

/** Уся дошка приймає колонку: `onDrop` — нове місце, рахуючи всі колонки. */
export function useColumnDropArea(
  ref: React.RefObject<HTMLElement | null>,
  board: string | undefined,
  onDrop: (column: string, index: number) => void,
) {
  const latest = React.useRef(onDrop)
  React.useLayoutEffect(() => {
    latest.current = onDrop
  })
  React.useEffect(() => {
    const element = ref.current
    if (!element || board === undefined) return
    let marked: HTMLElement | undefined
    const clear = () => {
      marked?.removeAttribute("data-drop-edge")
      marked = undefined
    }
    /** Нове місце колонки `id` під курсором; те саме місце — `undefined`. */
    const placeOf = (id: string, x: number) => {
      const slots = [...element.querySelectorAll<HTMLElement>(SLOT)]
      const from = slots.findIndex((slot) => slot.dataset.kanbanSlot === id)
      const place = columnPlaceAt(slots, x)
      if (from < 0 || !place) return undefined
      const to = dropIndex(from, place.index, place.edge)
      return to === from ? undefined : { ...place, to }
    }
    const cleanup = dropTargetForElements({
      element,
      canDrop: ({ source }) => columnDragOf(source.data, board) !== undefined,
      onDrag: ({ source, location }) => {
        const column = columnDragOf(source.data, board)
        const place =
          column && placeOf(column.id, location.current.input.clientX)
        if (place?.slot !== marked) clear()
        marked = place?.slot
        marked?.setAttribute("data-drop-edge", place?.edge ?? "")
      },
      onDragLeave: clear,
      onDrop: ({ source, location }) => {
        clear()
        const column = columnDragOf(source.data, board)
        const place =
          column && placeOf(column.id, location.current.input.clientX)
        if (column && place) latest.current(column.id, place.to)
      },
    })
    return () => {
      clear()
      cleanup()
    }
  }, [ref, board])
}
