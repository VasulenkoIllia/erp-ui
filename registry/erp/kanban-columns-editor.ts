import * as React from "react"
import { toast } from "sonner"

import type { KanbanColumn } from "@/registry/erp/kanban"
import { useColumnDropArea } from "@/registry/erp/kanban-column-drag"
import type { NameFormResult } from "@/registry/erp/kanban-name-form"
import { useRequest } from "@/registry/hooks/use-request"
import { announce } from "@/registry/lib/announce"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukBoard } from "@/registry/lib/i18n-uk-board"
import { moveItem } from "@/registry/lib/reorder"
import type { RequestFailure } from "@/registry/lib/request-failure"

/**
 * Частина erp/kanban: стан і запити зміни колонок (`columnsEdit`, ADR-0122). Ставиться разом з erp/kanban; меню, поля
 * й вікно видалення — erp/kanban-column-edit.
 *
 * - Порядок: нове місце видно одразу, на відмову колонка повертається зі сповіщенням. Поки сервер відповідає, ще раз
 *   не переставляють.
 * - Зміну чує скрінрідер; на вузькому контейнері, де видно одну колонку, — сповіщення.
 */

type ColumnAnswer = Promise<RequestFailure | undefined | void>

/**
 * Дії над колонками: зберегти на сервері й перечитати `columns`. Дія без своєї функції не показується. Відмова —
 * `RequestFailure` чи кинута помилка (ADR-0120): збій самого перечитування сюди не пускайте, зміну вже збережено.
 */
export interface KanbanColumnsEdit {
  onAdd?: (label: string) => ColumnAnswer
  onRename?: (column: string, label: string) => ColumnAnswer
  /** Нове місце колонки, від 0, серед усіх колонок. */
  onMove?: (column: string, index: number) => ColumnAnswer
  /** Видалити колонку, а всі її картки, і ті, яких на дошці не видно, перенести в колонку `moveTo`. */
  onDelete?: (column: string, moveTo: string) => ColumnAnswer
  /** Чому людина не змінює колонок («Колонки змінює керівник»): причина замість дій (SPEC §8.4). */
  deniedReason?: string
}

/** Місце колонки, на яке повертається фокус: меню, у згорнутої — «розгорнути», а якщо її перейменовують — поле. */
function columnControlOf(
  root: HTMLElement | null,
  column: string,
): HTMLElement | null {
  const id = CSS.escape(column)
  return (
    root?.querySelector<HTMLElement>(
      `[data-kanban-column-menu="${id}"], [data-kanban-toggle="${id}"], [data-kanban-column="${id}"] input`,
    ) ?? null
  )
}

/** Колонки в порядку `order`; невідомі йому (щойно додані) — в кінці. */
function inOrder<T>(
  columns: readonly KanbanColumn<T>[],
  order: readonly string[],
): readonly KanbanColumn<T>[] {
  const place = new Map(order.map((id, index) => [id, index]))
  const placeOf = ({ id }: KanbanColumn<T>) => place.get(id) ?? order.length
  return [...columns].sort((a, b) => placeOf(a) - placeOf(b))
}

/** Ключ картки з переліком колонок: картка бере його в меню «Перемістити в…», а колонки змінює людина. */
export function cardKeyWithColumns<T>(
  cardKey: ((card: T) => string) | undefined,
  columns: readonly KanbanColumn<T>[],
): ((card: T) => string) | undefined {
  if (!cardKey) return undefined
  const names = JSON.stringify(columns.map(({ id, label }) => [id, label]))
  return (card) => cardKey(card) + names
}

type Save = (
  name: string,
  request: () => ColumnAnswer,
  /** Текст після успіху. */
  done: string,
) => Promise<NameFormResult>

/** Запит проекту й повідомлення про зміну. */
function useSaveColumns(narrow: boolean): Save {
  const send = useRequest()
  return async (name, request, done) => {
    const outcome = await send(`board column ${name}`, request)
    if (outcome.status === "failed") return { error: outcome.message }
    if (outcome.status === "cancelled") return "cancelled"
    if (narrow) toast.success(done)
    else announce(done)
    return "saved"
  }
}

/** Порядок колонок: вибраний людиною, поки сервер не відповів, далі — той, що дав власник. */
function useColumnOrder<T>(
  saved: readonly KanbanColumn<T>[],
  edit: KanbanColumnsEdit | undefined,
  save: Save,
  onMoving: (column: string) => void,
) {
  const t = useErpUiT(ukBoard)
  const [moving, setMoving] = React.useState<{
    id: string
    order: readonly string[]
  } | null>(null)
  const columns = React.useMemo(
    () => (moving ? inOrder(saved, moving.order) : saved),
    [saved, moving],
  )
  const onMove = edit?.deniedReason === undefined ? edit?.onMove : undefined
  const canMove = onMove !== undefined && !moving && columns.length > 1
  const move = async (id: string, index: number) => {
    const order = columns.map((column) => column.id)
    const from = order.indexOf(id)
    const column = columns[from]?.label
    if (!canMove || column === undefined || from === index) return
    onMoving(id)
    setMoving({ id, order: moveItem(order, from, index) })
    const result = await save(
      "move",
      () => onMove(id, index),
      t("board.columns.moved", {
        column,
        place: index + 1,
        total: columns.length,
      }),
    )
    setMoving(null)
    if (typeof result === "object")
      toast.error(
        t("board.columns.moveFailed", { column, message: result.error }),
      )
  }
  return {
    columns,
    canMove,
    /** Колонка, яку сервер ще ставить на нове місце. */
    movingId: moving?.id,
    move,
  }
}

export type ColumnsEditor<T> = ReturnType<typeof useColumnsEditor<T>>

export function useColumnsEditor<T>({
  columns: saved,
  edit,
  root,
  scroller,
  board,
}: {
  columns: readonly KanbanColumn<T>[]
  edit: KanbanColumnsEdit | undefined
  root: React.RefObject<HTMLElement | null>
  scroller: React.RefObject<HTMLElement | null>
  /** Дошка, на якій колонку перетягують; на вузькому контейнері немає. */
  board: string | undefined
}) {
  const t = useErpUiT(ukBoard)
  const save = useSaveColumns(board === undefined)
  // Колонка, яку видно на вузькому контейнері: вибрана в перемикачі, переставлена чи та, куди перейшли картки.
  const [activeId, setActive] = React.useState<string>()
  const order = useColumnOrder(saved, edit, save, setActive)
  useColumnDropArea(
    scroller,
    order.canMove ? board : undefined,
    (column, index) => {
      void order.move(column, index)
    },
  )
  const [renamingId, setRenaming] = React.useState<string | null>(null)
  const [deleting, setDeleting] = React.useState<KanbanColumn<T> | null>(null)
  // Поле назви чи вікно зникає разом зі станом — після рендеру фокус на меню колонки (WCAG 2.4.3): до нього нової
  // колонки ще немає в документі, а видалена ще є.
  const focusColumn = React.useRef<string | null>(null)
  React.useLayoutEffect(() => {
    if (deleting || focusColumn.current === null) return
    columnControlOf(root.current, focusColumn.current)?.focus()
    focusColumn.current = null
  }, [renamingId, deleting, root])

  const rename = async (
    column: KanbanColumn<T>,
    label: string,
  ): Promise<NameFormResult> => {
    if (label === column.label) return "saved"
    if (!edit?.onRename) return "cancelled"
    const { onRename } = edit
    return save(
      "rename",
      () => onRename(column.id, label),
      t("board.columns.renamed", { column: label }),
    )
  }
  const add = async (label: string): Promise<NameFormResult> => {
    if (!edit?.onAdd) return "cancelled"
    const { onAdd } = edit
    return save(
      "add",
      () => onAdd(label),
      t("board.columns.added", { column: label }),
    )
  }
  const remove = async (
    column: KanbanColumn<T>,
    target: KanbanColumn<T>,
  ): Promise<NameFormResult> => {
    if (!edit?.onDelete) return "cancelled"
    const { onDelete } = edit
    return save(
      "delete",
      () => onDelete(column.id, target.id),
      t("board.columns.deleted", {
        column: column.label,
        target: target.label,
      }),
    )
  }

  return {
    ...order,
    edit,
    activeId,
    /** Показати колонку на вузькому контейнері; поле назви попередньої закривається. */
    show: (id: string) => {
      setActive(id)
      if (board === undefined) setRenaming(null)
    },
    renamingId,
    startRename: setRenaming,
    stopRename: () => {
      focusColumn.current = renamingId
      setRenaming(null)
    },
    rename,
    add,
    /** Колонка у вікні видалення — знімок: на час запиту вона могла вже зникнути з `columns`. */
    deleting,
    startDelete: setDeleting,
    /** Закрити вікно; фокус — на колонку `focusId`. */
    stopDelete: (focusId: string) => {
      focusColumn.current = focusId
      setDeleting(null)
    },
    remove,
  }
}
