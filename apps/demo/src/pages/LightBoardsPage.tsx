import { useState } from "react"

import { SegmentedControl } from "@/registry/erp/segmented-control"

import { PageHeader } from "./PageHeader"
import { Section } from "./Section"
import { MeetingsSection } from "./light-boards-calendar"
import { TaskBoardDemo } from "./light-boards-kanban"
import {
  EMPTY_BOARD,
  SERVER_MODES,
  TASK_BOARD,
  useLightBoardsT,
  useServerBoard,
  type ServerMode,
} from "./light-boards-model"

/**
 * Легкий набір у демо, дошка й календар (ADR-0122): людина сама змінює колонки дошки, а подію створює кліком по
 * порожньому дню чи годині. Сервер — у сторінці (`light-boards-model`), без моків і шару даних кіта.
 */
export function LightBoardsPage() {
  const t = useLightBoardsT()
  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} lead={t("lead")} />
      <BoardSection />
      <MeetingsSection />
      <BoardStatesSection />
    </div>
  )
}

function BoardSection() {
  const t = useLightBoardsT()
  const [mode, setMode] = useState<ServerMode>("works")
  const server = useServerBoard(TASK_BOARD, mode, t("board.limit"))
  return (
    <Section title={t("board.title")} description={t("board.description")}>
      <SegmentedControl<ServerMode>
        aria-label={t("board.modeLabel")}
        value={mode}
        onValueChange={setMode}
        options={SERVER_MODES.map((value) => ({
          value,
          label: t(`board.modes.${value}`),
        }))}
      />
      <TaskBoardDemo
        label={t("board.label")}
        server={server}
        columnsEdit={server.columnsEdit}
      />
    </Section>
  )
}

/** Порожня дошка й дошка без права змінювати колонки. */
function BoardStatesSection() {
  const t = useLightBoardsT()
  const empty = useServerBoard(EMPTY_BOARD, "works", "")
  const denied = useServerBoard(TASK_BOARD, "works", "")
  return (
    <Section title={t("states.title")}>
      <h3 className="text-sm font-semibold">{t("states.empty")}</h3>
      <TaskBoardDemo
        label={t("states.empty")}
        server={empty}
        columnsEdit={empty.columnsEdit}
      />
      <h3 className="text-sm font-semibold">{t("states.denied")}</h3>
      <TaskBoardDemo
        label={t("states.denied")}
        server={denied}
        columnsEdit={{
          ...denied.columnsEdit,
          deniedReason: t("states.deniedReason"),
        }}
      />
    </Section>
  )
}
