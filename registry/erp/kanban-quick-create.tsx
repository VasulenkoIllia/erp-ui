import { KanbanNameAdd } from "@/registry/erp/kanban-name-form"
import { useRequest } from "@/registry/hooks/use-request"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukBoard } from "@/registry/lib/i18n-uk-board"

/**
 * Швидке створення картки в колонці дошки (erp/kanban, UI07, ADR-0100): кнопка «Додати картку» стає
 * полем назви з «Додати» й «Скасувати» (erp/kanban-name-form). Ставиться разом з erp/kanban.
 *
 * - Enter додає, Esc у полі закриває його й повертає фокус на кнопку. Після створення поле порожнє й лишається
 *   відкритим: наступну картку можна вводити одразу.
 * - Помилку (`onCreate` повертає текст чи кидає) видно під полем, введене не губиться (SPEC §8.3). Порожня назва —
 *   «Заповніть це поле» без запиту. Повторне натискання, поки йде запит, нічого не надсилає.
 */
export interface KanbanQuickCreateProps {
  /** Назва колонки: «Додати картку в колонку «Нові»». */
  column: string
  /** Підпис поля для скрінрідера: «Назва угоди»; за замовчуванням — «Назва». */
  label?: string
  /** Створити картку; повертає текст помилки чи `undefined`, якщо створено. */
  onCreate: (name: string) => Promise<string | undefined>
}

export function KanbanQuickCreate({
  column,
  label,
  onCreate,
}: KanbanQuickCreateProps) {
  const t = useErpUiT(ukBoard)
  const send = useRequest()
  return (
    <KanbanNameAdd
      text={t("board.quickCreate.open")}
      openLabel={t("board.quickCreate.openIn", { column })}
      label={label ?? t("board.quickCreate.label")}
      onCreate={async (name) => {
        const outcome = await send("board card create", () => onCreate(name))
        if (outcome.status === "failed") return { error: outcome.message }
        if (outcome.status === "cancelled") return "cancelled"
        return outcome.answer === undefined
          ? "saved"
          : { error: outcome.answer }
      }}
    />
  )
}
