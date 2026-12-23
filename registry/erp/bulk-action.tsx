import { useDataProvider } from "@/registry/lib/ra-core"
import { toast } from "sonner"

import {
  useBulkActionView,
  type BulkAction,
  type BulkActionBase,
  type BulkConfirmTexts,
  type BulkOutcome,
} from "@/registry/erp/bulk-action-parts"
import { useApiErrorMessage } from "@/registry/hooks/use-api-error-message"
import { useMe } from "@/registry/hooks/use-me"
import { isApiError } from "@/registry/lib/api"
import { hasPermission } from "@/registry/lib/auth"
import type { ErpDataProvider } from "@/registry/lib/data-provider"
import { useFormat } from "@/registry/lib/format"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukDocuments } from "@/registry/lib/i18n-uk-documents"
import { ukLists } from "@/registry/lib/i18n-uk-lists"
import type { BulkSelection, Job } from "@/registry/lib/jobs"

/**
 * Масова дія зі списку фоновою задачею сервера (SPEC §8.1 стани 12–14, ADR-0018, ADR-0066).
 *
 *   const cancel = useBulkAction({ resource, action: "cancel", selection, filter, label, reason: "required", texts })
 *   <ListReport bulk={{ actions: [{ id: "cancel", render: cancel.button }], rowLabel }} … />
 *   {cancel.dialog}
 *
 * - Кнопка панелі вибраного — з правом ролі `<ресурс>:<дія>`; без нього неактивна з причиною (§8.4).
 * - Підтвердження з кількістю й кнопкою-наслідком; дія з причиною — поле причини, одна на всі записи.
 *   Обов'язкова причина порожня — помилка біля поля, задача не починається; відмову сервера щодо
 *   причини (422) теж видно біля поля.
 * - Запуск — `startBulk` (`POST /<ресурс>/bulk/<дія>`), прогрес і підсумок — сповіщення
 *   erp/job-progress поза сторінкою (окремим чанком, прогрів — при відкритті підтвердження), невдачі —
 *   «Подробиці» з причиною кожної групи. Після запуску вибір знімається, фокус — на таблицю.
 * - Кнопка й підтвердження — `erp/bulk-action-parts`; для свого сервера — `erp/selection-action` (ADR-0120).
 */

export type { BulkAction }

// Прогрес задачі потрібен лише після запуску (ADR-0009).
const loadJobProgress = () => import("./job-progress")

export interface BulkActionTexts extends BulkConfirmTexts {
  /** Чому кнопка неактивна без права ролі. */
  denied: string
  /** Назва задачі в сповіщенні: «Скасування пропозицій». */
  progress: string
  /** Підсумок задачі: «Скасовано 8 з 10, не скасовано: 2»; без нього — текст кіта. */
  summary?: (job: Job) => string
}

/** Суфікси рядків масової дії модуля під її префіксом: `quotes.bulk.cancel.title`, `.done`. */
export type BulkActionTextKey =
  "title" | "description" | "confirm" | "progress" | "partial" | "done"

/**
 * Тексти масової дії з рядків модуля під префіксом `key` (ADR-0066, ADR-0086): заголовок і кнопка
 * підтвердження з кількістю (`count`, `value`), наслідок, назва задачі й підсумок — «Скасовано 8»
 * (`value`) чи «Скасовано 8 з 10, не скасовано: 2» (`done`, `total`, `failed`). `denied` — причина без
 * права ролі.
 */
export function useBulkActionTexts<Key extends string>(
  key: Key,
  t: (
    key: NoInfer<`${Key}.${BulkActionTextKey}`>,
    options?: Record<string, unknown>,
  ) => string,
  denied: string,
): BulkActionTexts {
  const format = useFormat()
  return {
    title: (count, value) => t(`${key}.title`, { count, value }),
    description: t(`${key}.description`),
    confirm: (count, value) => t(`${key}.confirm`, { count, value }),
    denied,
    progress: t(`${key}.progress`),
    summary: (job: Job) =>
      job.failed
        ? t(`${key}.partial`, {
            done: format.number(job.succeeded),
            total: format.number(job.total),
            failed: format.number(job.failed),
          })
        : t(`${key}.done`, { value: format.number(job.succeeded) }),
  }
}

export interface BulkActionOptions extends BulkActionBase {
  resource: string
  /** Дія API й права: `POST /<ресурс>/bulk/<дія>`, `<ресурс>:<дія>`. */
  action: string
  texts: BulkActionTexts
  /** Причина невдачі за кодом мовою модуля; загальні коди й заборони документа кіт знає сам. */
  failureLabel?: (code: string) => string | undefined
}

function useStartBulk(options: BulkActionOptions) {
  const t = useErpUiT(ukDocuments, ukLists)
  const errorMessage = useApiErrorMessage()
  const dataProvider = useDataProvider<ErpDataProvider>()
  const { resource, action, texts, failureLabel } = options
  return async (
    target: BulkSelection,
    reason: string | undefined,
  ): Promise<BulkOutcome> => {
    const startJob = async () => {
      // Спершу чанк: якщо він не завантажився, задачу не запущено й видно чому.
      const { showJobProgress } = await loadJobProgress()
      const { jobId } = await dataProvider.startBulk(
        resource,
        action,
        target,
        reason === undefined ? undefined : { reason },
      )
      return { showJobProgress, jobId }
    }
    let started: Awaited<ReturnType<typeof startJob>>
    try {
      started = await startJob()
    } catch (error) {
      const reasonError = isApiError(error)
        ? error.fieldErrors?.reason
        : undefined
      if (reasonError) return { reasonError }
      toast.error(t("jobs.failed", { message: errorMessage(error) }))
      return "failed"
    }
    // Поза `try`: задачу вже прийнято, повтор із діалогу запустив би її вдруге.
    started.showJobProgress({
      jobId: started.jobId,
      title: texts.progress,
      summary: texts.summary,
      failureLabel,
    })
    return "started"
  }
}

export function useBulkAction(options: BulkActionOptions): BulkAction {
  const { resource, action, texts } = options
  // Право ролі — як у панелі дій документа: дія лише над своїми теж дає кнопку, решту скаже звіт.
  const { data: me } = useMe()
  const canAccess = hasPermission(me?.permissions ?? [], resource, action)
  const start = useStartBulk(options)
  return useBulkActionView({
    ...options,
    deniedReason: canAccess ? undefined : texts.denied,
    onOpen: () => {
      // Лише прогрів чанка: збій покаже запуск задачі.
      loadJobProgress().catch(() => undefined)
    },
    onRun: start,
  })
}
