import { useRef, useState } from "react"
import { toast } from "sonner"

import {
  Kanban,
  useKanbanNarrow,
  type KanbanColumn,
  type KanbanColumnsEdit,
} from "@/registry/erp/kanban"
import { KanbanCard } from "@/registry/erp/kanban-card"
import { KanbanQuickCreate } from "@/registry/erp/kanban-quick-create"
import { useRequest } from "@/registry/hooks/use-request"

import {
  type ServerBoard,
  type TaskCard,
  type useServerBoard,
} from "./light-boards-model"

const NO_COLUMNS: ReadonlySet<string> = new Set()

/** Дошка проекту зі своїм сервером: колонки й картки зі стану сторінки, дії — запити «сервера». */
export function TaskBoardDemo({
  label,
  server,
  columnsEdit,
}: {
  label: string
  server: ReturnType<typeof useServerBoard>
  columnsEdit: KanbanColumnsEdit
}) {
  const send = useRequest()
  const container = useRef<HTMLDivElement>(null)
  const narrow = useKanbanNarrow(container)
  const [collapsed, setCollapsed] = useState(NO_COLUMNS)
  const { board, addCard, moveCard } = server
  const columns = toColumns(board, async (title, column) => {
    const outcome = await send("card create", () => addCard(title, column))
    return outcome.status === "failed" ? outcome.message : undefined
  })
  const move = async (card: TaskCard, column: string) => {
    const outcome = await send("card move", () => moveCard(card.id, column))
    if (outcome.status === "failed") toast.error(outcome.message)
  }
  return (
    <div ref={container}>
      <Kanban
        label={label}
        columns={columns}
        getCardId={(card) => card.id}
        renderCard={(card, column) => (
          <KanbanCard
            label={card.title}
            move={{
              columns: board.columns,
              current: column.id,
              onMove: (next) => void move(card, next),
            }}
          >
            {card.title}
          </KanbanCard>
        )}
        narrow={narrow}
        collapsed={collapsed}
        onCollapsedChange={(column, isCollapsed) => {
          setCollapsed((current) => {
            const next = new Set(current)
            if (isCollapsed) next.add(column)
            else next.delete(column)
            return next
          })
        }}
        drag={{
          canDrag: () => true,
          onDrop: (card, column) => void move(card, column),
        }}
        columnsEdit={columnsEdit}
      />
    </div>
  )
}

function toColumns(
  { columns, cards }: ServerBoard,
  onCreate: (title: string, column: string) => Promise<string | undefined>,
): KanbanColumn<TaskCard>[] {
  return columns.map(({ id, label }) => {
    const own = cards.filter((card) => card.column === id)
    return {
      id,
      label,
      total: own.length,
      cards: own,
      header: (
        <KanbanQuickCreate
          column={label}
          onCreate={(title) => onCreate(title, id)}
        />
      ),
    }
  })
}
