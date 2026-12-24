import { toast } from "sonner"

import {
  useBulkActionView,
  type BulkAction,
  type BulkActionBase,
  type BulkConfirmTexts,
} from "@/registry/erp/bulk-action-parts"
import { JobOutcome, mergeFailures } from "@/registry/erp/job-failures"
import { useRequest } from "@/registry/hooks/use-request"
import { useFormat } from "@/registry/lib/format"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukLists } from "@/registry/lib/i18n-uk-lists"
import {
  JOB_FAILURE_SAMPLE,
  type BulkSelection,
  type JobFailureGroup,
} from "@/registry/lib/jobs"
import type { RequestFailure } from "@/registry/lib/request-failure"

/**
 * Масова дія зі списку для проекту зі своїм сервером (SPEC §8.1 стан 12, ADR-0120): кнопка панелі вибраного,
 * підтвердження з кількістю, причина й підсумок. Без ra-core; фонова задача сервера кіта — `erp/bulk-action`.
 *
 *   const selection = useRowSelection([filter])
 *   const pay = useSelectionAction({ selection, filter, label: "Позначити оплаченими", texts, onRun: markPaid })
 *   <DataTable selection={selection} rowLabel={…} bulkActions={pay.button} … />
 *   {pay.dialog}
 *
 * - `onRun` робить запит, перечитує список і повертає підсумок сервера: скільки записів змінено і які — ні, з
 *   причиною мовою інтерфейсу. Поки сервер відповідає, вікно не закрити й дію не повторити: межу часу запиту
 *   (`AbortSignal.timeout`) ставить проект.
 * - Підсумок — сповіщення: «Готово: 12» зникає само; «Готово 10 з 12, не вдалося: 2» чекає на людину, з «Подробиці»
 *   (причини й записи). Після дії вибір знімається, фокус — на таблицю.
 * - Відмова — `RequestFailure` чи кинута помилка: нічого не змінено, вікно лишається, причина — у сповіщенні. Збій
 *   самого перечитування списку сюди не пускайте (`reload().catch(…)`): дію вже виконано, а людина її повторить.
 * - Відповідь, з якої підсумку не прочитати, — не «Готово»: сповіщення просить перевірити список.
 * - Вибір «усі за фільтром» приходить як `{ filter, exclude }`: сервер сам бере записи за фільтром.
 * - Без права — `deniedReason`: кнопку видно, але вона неактивна з причиною (SPEC §8.4). Права перевіряє й сервер.
 */

/** Записи, яких дія не змінила, з однієї причини. */
export interface SelectionFailure {
  /** Причина мовою інтерфейсу: «Рахунок уже оплачено». */
  reason: string
  /** Записи: `title` — як їх впізнає людина (номер рахунку). Досить перших `JOB_FAILURE_SAMPLE`. */
  items: readonly { id: string | number; title?: string }[]
  /** Скільки їх усього, якщо `items` — лише перші. */
  count?: number
}

/** Підсумок дії від сервера проекту. */
export interface SelectionActionResult {
  /** Скільки записів змінено. */
  succeeded: number
  /** Скільки не змінено, якщо сервер причин не дає: тоді видно лише числа, без «Подробиці». */
  failed?: number
  failures?: readonly SelectionFailure[]
}

export interface SelectionActionOptions extends BulkActionBase {
  texts: BulkConfirmTexts & {
    /** Свій підсумок: «Оплачено 10 з 12 рахунків»; без нього — текст кіта. */
    summary?: (succeeded: number, failed: number) => string
  }
  deniedReason?: string
  onRun: (
    target: BulkSelection,
    reason: string | undefined,
  ) => Promise<SelectionActionResult | RequestFailure>
}

/** Сповіщення без невдач зникає само, як і будь-яке без дій (SPEC §8.2). */
const DONE_TOAST_MS = 8000

/** Невдача як її віддають сервери: порожній список — `null`, число — рядком (SQL). */
type LooseFailure = Pick<SelectionFailure, "reason" | "count"> & {
  items?: SelectionFailure["items"] | null
}

interface Summary {
  succeeded: number
  failed: number
  groups: JobFailureGroup[]
}

/** Невдачі проекту у вигляді груп діалогу «Подробиці»: та сама причина — одна група. */
function failureGroups(failures: readonly LooseFailure[]): JobFailureGroup[] {
  return mergeFailures(
    failures
      .map(({ reason, items, count }) => ({
        code: reason,
        count: Math.max(Number(count) || 0, items?.length ?? 0),
        retryable: false,
        items: (items ?? [])
          .slice(0, JOB_FAILURE_SAMPLE)
          .map(({ id, title }) => ({ id: String(id), title })),
      }))
      .filter((group) => group.count > 0),
  )
}

/** Кількість числом чи рядком; `null` — не кількість (список, порожній рядок). */
function countOf(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null
  const count = value === "" ? Number.NaN : Number(value)
  return Number.isFinite(count) ? count : null
}

/**
 * Підсумок відповіді; `null` — його не прочитати: дія могла виконатись, але скільки записів змінено, невідомо. Частину,
 * яку не прочитати, не відкидаємо: інакше невдачі показали б як «Готово».
 */
function summaryOf(answer: unknown): Summary | null {
  if (typeof answer !== "object" || answer === null) return null
  const { succeeded, failed, failures } = answer as Record<string, unknown>
  const done = countOf(succeeded)
  const rest = countOf(failed ?? 0)
  const list = failures ?? []
  if (done === null || rest === null || !Array.isArray(list)) return null
  try {
    const groups = failureGroups(list as LooseFailure[])
    const explained = groups.reduce((sum, group) => sum + group.count, 0)
    return { succeeded: done, failed: Math.max(rest, explained), groups }
  } catch {
    // Невдача не тієї форми (`[null]`, `items` об'єктом): причину назве виклик, рядком у консолі.
    return null
  }
}

export function useSelectionAction(
  options: SelectionActionOptions,
): BulkAction {
  const { label, texts, deniedReason, onRun } = options
  const t = useErpUiT(ukLists)
  const format = useFormat()
  const send = useRequest()

  const showSummary = ({ succeeded, failed, groups }: Summary) => {
    const text =
      texts.summary?.(succeeded, failed) ??
      (failed
        ? t("jobs.partial", {
            done: format.number(succeeded),
            total: format.number(succeeded + failed),
            failed: format.number(failed),
          })
        : t("jobs.done", { value: format.number(succeeded) }))
    toast(
      <div className="grid w-full gap-2">
        <JobOutcome
          text={text}
          isPartial={failed > 0}
          failures={groups}
          title={label}
          reason={(reason) => reason}
        />
      </div>,
      {
        duration: failed ? Number.POSITIVE_INFINITY : DONE_TOAST_MS,
        closeButton: true,
      },
    )
  }

  return useBulkActionView({
    ...options,
    deniedReason,
    onRun: async (target, reason) => {
      const outcome = await send("bulk action", async () => {
        const answer = await onRun(target, reason)
        // Підсумок — за `succeeded`, а не за відсутністю `kind`: своє поле `kind` може мати й відповідь сервера.
        const summary = summaryOf(answer)
        return summary || !("kind" in Object(answer))
          ? { summary }
          : (answer as RequestFailure)
      })
      if (outcome.status === "done") {
        if (outcome.answer.summary) showSummary(outcome.answer.summary)
        else {
          console.error(
            "erp-ui: bulk action answer is not { succeeded, failed?, failures? }",
          )
          toast.warning(t("jobs.unknownResult"), {
            duration: Number.POSITIVE_INFINITY,
            closeButton: true,
          })
        }
        return "started"
      }
      if (outcome.status === "failed")
        toast.error(t("jobs.failed", { message: outcome.message }))
      return "failed"
    },
  })
}
