import * as React from "react"

import { ConfirmDialog } from "@/registry/erp/confirm-dialog"
import { tableTabStop } from "@/registry/erp/data-table-selection"
import { DeniedAction } from "@/registry/erp/denied-action"
import { TransitionReasonField } from "@/registry/erp/reason-field"
import type { FilterValue } from "@/registry/lib/api"
import { useFormat } from "@/registry/lib/format"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukDocuments } from "@/registry/lib/i18n-uk-documents"
import { ukLists } from "@/registry/lib/i18n-uk-lists"
import { ACTION_ICONS, type ActionIcon } from "@/registry/lib/icons"
import type { BulkSelection } from "@/registry/lib/jobs"
import {
  toBulkSelection,
  type RowSelection,
} from "@/registry/lib/row-selection"
import { Button } from "@/registry/ui/button"

/**
 * Кнопка панелі вибраного й підтвердження масової дії (SPEC §8.1 стан 12, §8.2; ADR-0066, ADR-0120). Без ra-core: що
 * робить запуск, вирішує `erp/bulk-action` (фонова задача сервера кіта) чи `erp/selection-action` (свій сервер).
 */

/** Тексти підтвердження. */
export interface BulkConfirmTexts {
  /** Заголовок підтвердження для `count` записів: «Скасувати 3 пропозиції?». */
  title: (count: number, value: string) => string
  /** Наслідок дії під заголовком. */
  description: string
  /** Кнопка-наслідок: «Скасувати 3 пропозиції» (SPEC §8.2). */
  confirm: (count: number, value: string) => string
}

/** Кнопка, вибір і підтвердження — спільні для обох серверів. */
export interface BulkActionBase {
  /** Вибір списку: після запуску знімається. */
  selection: RowSelection
  /** Фільтр списку: для вибору «усі за фільтром». */
  filter: Record<string, FilterValue>
  label: string
  icon?: ActionIcon
  /** Основна дія панелі — із заливкою; решта — контуром. */
  variant?: "default" | "outline"
  /** Причина, одна на всі записи: `required` — без неї дія не починається (ADR-0066). */
  reason?: "required" | "optional"
  /** Червона кнопка підтвердження: видалення, скасування. */
  destructive?: boolean
}

export interface BulkAction {
  /** Кнопка панелі вибраного для `count` записів (`bulkActions` таблиці, `ListReportBulkAction.render`). */
  button: (count: number) => React.ReactNode
  /**
   * Підтвердження — на сторінці поруч зі списком, а не в панелі: після запуску вибір знімається,
   * панель зникає, а діалог має закритись і повернути фокус на таблицю.
   */
  dialog: React.ReactNode
}

/** Чим скінчився запуск: дію прийнято, причину відхилено (код 422) чи інша відмова (її вже показано). */
export type BulkOutcome = "started" | "failed" | { reasonError: string }

export interface BulkActionViewOptions extends BulkActionBase {
  texts: BulkConfirmTexts
  /** Чому кнопка неактивна; без причини — активна. */
  deniedReason: string | undefined
  /** Відкрили підтвердження: прогріти чанк. */
  onOpen?: () => void
  onRun: (
    target: BulkSelection,
    reason: string | undefined,
  ) => Promise<BulkOutcome>
}

export function useBulkActionView(options: BulkActionViewOptions): BulkAction {
  const { label, icon, variant = "outline", deniedReason } = options
  const [open, setOpen] = React.useState(false)
  // Кількість лишається в заголовку, поки діалог зникає після запуску. Вибір — знімок у момент
  // кліку: підтверджують саме ці записи, навіть якщо фільтр чи вибір зміниться під діалогом.
  const [target, setTarget] = React.useState<{
    count: number
    selection: BulkSelection
  }>({ count: 0, selection: { ids: [] } })
  const table = React.useRef<Element | null>(null)
  const Icon = icon ? ACTION_ICONS[icon] : null
  const content = (
    <>
      {Icon ? <Icon aria-hidden /> : null}
      {label}
    </>
  )
  const button = (selected: number) =>
    deniedReason === undefined ? (
      <Button
        size="sm"
        variant={variant}
        onClick={(event) => {
          options.onOpen?.()
          table.current = event.currentTarget.closest(
            '[data-slot="data-table"]',
          )
          setTarget({
            count: selected,
            selection: toBulkSelection(options.selection.state, options.filter),
          })
          setOpen(true)
        }}
      >
        {content}
      </Button>
    ) : (
      <DeniedAction variant={variant} size="sm" reason={deniedReason}>
        {content}
      </DeniedAction>
    )
  const dialog = (
    <BulkActionDialog
      options={options}
      open={open}
      count={target.count}
      onClose={() => {
        setOpen(false)
      }}
      onConfirm={async (reason) => {
        const outcome = await options.onRun(target.selection, reason)
        if (outcome === "started") {
          setOpen(false)
          options.selection.clear()
        }
        return outcome
      }}
      returnFocus={() => tableTabStop(table.current)}
    />
  )
  return { button, dialog }
}

function BulkActionDialog({
  options,
  open,
  count,
  onClose,
  onConfirm,
  returnFocus,
}: {
  options: BulkActionViewOptions
  open: boolean
  count: number
  onClose: () => void
  onConfirm: (reason: string | undefined) => Promise<BulkOutcome>
  returnFocus: () => HTMLElement | null
}) {
  const t = useErpUiT(ukDocuments, ukLists)
  const format = useFormat()
  const fieldRef = React.useRef<HTMLTextAreaElement>(null)
  const [reason, setReason] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  // Кожне відкриття — з порожнього поля.
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setReason("")
      setError(null)
    }
  }
  const { texts, destructive } = options
  const value = format.number(count)
  const fail = (message: string) => {
    setError(message)
    fieldRef.current?.focus()
  }
  const confirm = async () => {
    const text = reason.trim()
    if (options.reason === "required" && !text)
      return fail(t("documentActions.reasonRequired"))
    const outcome = await onConfirm(options.reason && text ? text : undefined)
    if (typeof outcome === "object")
      fail(
        outcome.reasonError === "required"
          ? t("documentActions.reasonRequired")
          : t("apiErrors.validation"),
      )
  }
  return (
    <ConfirmDialog
      open={open}
      title={texts.title(count, value)}
      description={texts.description}
      confirmLabel={texts.confirm(count, value)}
      destructive={destructive}
      cancelLabel={t("documentActions.keep")}
      onClose={onClose}
      onConfirm={confirm}
      returnFocus={returnFocus}
      lockWhileBusy
      body={
        options.reason ? (
          <TransitionReasonField
            ref={fieldRef}
            reason={options.reason}
            value={reason}
            error={error}
            onChange={(next) => {
              setReason(next)
              setError(null)
            }}
          />
        ) : null
      }
    />
  )
}
