import * as React from "react"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  EllipsisIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"

import { ConfirmDialog } from "@/registry/erp/confirm-dialog"
import { DeniedAction } from "@/registry/erp/denied-action"
import type { KanbanColumn } from "@/registry/erp/kanban"
import type { ColumnsEditor } from "@/registry/erp/kanban-columns-editor"
import { KanbanNameAdd, KanbanNameForm } from "@/registry/erp/kanban-name-form"
import { useFormat } from "@/registry/lib/format"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukBoard } from "@/registry/lib/i18n-uk-board"
import { Button } from "@/registry/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/registry/ui/dropdown-menu"
import { Field, FieldError, FieldLabel } from "@/registry/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/registry/ui/select"
import { Spinner } from "@/registry/ui/spinner"

/**
 * Частина erp/kanban: меню «⋯» колонки, поле нової назви, «Додати колонку» й вікно видалення (ADR-0122). Ставиться
 * разом з erp/kanban; стан і запити — erp/kanban-columns-editor.
 *
 * - Дія без своєї функції не показується; `deniedReason` — причина замість дій (SPEC §8.4).
 * - Перейменування — поле на місці назви; фокус після нього — на меню колонки (WCAG 2.4.3).
 * - Видалення: вікно питає, куди перейдуть картки (вибрано сусідню колонку); останню колонку не видаляють. Число
 *   карток — лише тих, що видно на дошці, про решту (фільтр) вікно каже словами «усі картки». Поки сервер відповідає,
 *   вікно не закрити; відмова — текстом у вікні. Вибрана колонка тим часом зникла — людина вибирає іншу сама. Фокус після «Скасувати» — на меню колонки, після видалення — на
 *   колонці, куди перейшли картки.
 */

/** Меню «⋯» шапки колонки; без жодної дії його немає. */
export function ColumnMenu<T>({
  column,
  editor,
}: {
  column: KanbanColumn<T>
  editor: ColumnsEditor<T>
}) {
  const t = useErpUiT(ukBoard)
  const { edit, columns } = editor
  // Перейменування й видалення беруть фокус самі: меню, що зникає, його не повертає.
  const keepsFocus = React.useRef(true)
  if (!edit?.onRename && !edit?.onMove && !edit?.onDelete) return null
  const index = columns.findIndex(({ id }) => id === column.id)
  const isLast = columns.length === 1
  const moveItemOf = (step: -1 | 1) => {
    const to = index + step
    return (
      <DropdownMenuItem
        disabled={!editor.canMove || to < 0 || to >= columns.length}
        onClick={() => {
          void editor.move(column.id, to)
        }}
      >
        {step < 0 ? (
          <ArrowLeftIcon aria-hidden />
        ) : (
          <ArrowRightIcon aria-hidden />
        )}
        {t(step < 0 ? "board.columns.moveLeft" : "board.columns.moveRight")}
      </DropdownMenuItem>
    )
  }
  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) keepsFocus.current = true
      }}
    >
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("board.columns.menu", { column: column.label })}
            data-kanban-column-menu={column.id}
            className="touch-target relative"
          />
        }
      >
        {editor.movingId === column.id ? (
          <Spinner aria-hidden />
        ) : (
          <EllipsisIcon aria-hidden />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-60"
        finalFocus={() => keepsFocus.current}
      >
        {edit.deniedReason === undefined ? (
          <>
            {edit.onRename ? (
              <DropdownMenuItem
                onClick={() => {
                  keepsFocus.current = false
                  editor.startRename(column.id)
                }}
              >
                <PencilIcon aria-hidden />
                {t("board.columns.rename")}
              </DropdownMenuItem>
            ) : null}
            {edit.onMove ? (
              <>
                {moveItemOf(-1)}
                {moveItemOf(1)}
              </>
            ) : null}
            {edit.onDelete ? (
              <>
                {edit.onRename || edit.onMove ? (
                  <DropdownMenuSeparator />
                ) : null}
                <DropdownMenuItem
                  variant="destructive"
                  disabled={isLast}
                  onClick={() => {
                    keepsFocus.current = false
                    editor.startDelete(column)
                  }}
                >
                  <Trash2Icon aria-hidden />
                  {t("board.columns.delete")}
                </DropdownMenuItem>
                {isLast ? (
                  <MenuReason>{t("board.columns.lastReason")}</MenuReason>
                ) : null}
              </>
            ) : null}
          </>
        ) : (
          <MenuReason>{edit.deniedReason}</MenuReason>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Причина — текст для читання, а не вимкнена дія: повний контраст (WCAG 1.4.3). */
function MenuReason({ children }: { children: React.ReactNode }) {
  return (
    <DropdownMenuItem
      disabled
      className="whitespace-normal text-muted-foreground data-disabled:opacity-100"
    >
      {children}
    </DropdownMenuItem>
  )
}

/** Поле нової назви на місці назви колонки. */
export function ColumnRename<T>({
  column,
  editor,
}: {
  column: KanbanColumn<T>
  editor: ColumnsEditor<T>
}) {
  const t = useErpUiT(ukBoard)
  return (
    <KanbanNameForm
      label={t("board.columns.renameLabel", { column: column.label })}
      initialName={column.label}
      submitLabel={t("board.columns.save")}
      afterSave="close"
      onSubmit={(name) => editor.rename(column, name)}
      onClose={editor.stopRename}
    />
  )
}

/** «Додати колонку»: кнопка стає полем назви; без права — неактивна з причиною. */
export function ColumnAdd<T>({
  editor,
  compact,
}: {
  editor: ColumnsEditor<T>
  /** Після останньої колонки — лише «+»: дошка не ширшає без потреби. */
  compact: boolean
}) {
  const t = useErpUiT(ukBoard)
  const { edit } = editor
  const slot = React.useRef<HTMLDivElement>(null)
  // Нова колонка відсуває поле вбік, а фокус лишається в ньому: дошка, ширша за екран, іде за полем. Не
  // `scrollIntoView`: той прокрутив би й сторінку, а в дошки, прокрученої вниз, — ще й картки.
  const count = editor.columns.length
  React.useLayoutEffect(() => {
    const field = slot.current
    const board = field?.closest('[data-slot="kanban-scroll"]')
    if (!board || !field?.contains(document.activeElement)) return
    const hidden =
      field.getBoundingClientRect().right - board.getBoundingClientRect().right
    if (hidden > 0) board.scrollLeft += hidden
  }, [count])
  if (!edit?.onAdd) return null
  if (edit.deniedReason !== undefined)
    return (
      <DeniedAction
        reason={edit.deniedReason}
        variant="ghost"
        size={compact ? "icon-sm" : "sm"}
        aria-label={compact ? t("board.columns.add") : undefined}
        className={compact ? "touch-target relative" : "w-full justify-start"}
      >
        <PlusIcon aria-hidden />
        {compact ? null : t("board.columns.add")}
      </DeniedAction>
    )
  return (
    <div ref={slot}>
      <KanbanNameAdd
        text={t("board.columns.add")}
        label={t("board.columns.addLabel")}
        onCreate={editor.add}
        compact={compact}
      />
    </div>
  )
}

/** Вікно видалення колонки з вибором, куди перейдуть її картки. */
export function ColumnDeleteDialog<T>({
  column,
  editor,
}: {
  column: KanbanColumn<T>
  editor: ColumnsEditor<T>
}) {
  const t = useErpUiT(ukBoard)
  const format = useFormat()
  const id = React.useId()
  const [error, setError] = React.useState<string>()
  const index = editor.columns.findIndex((each) => each.id === column.id)
  const targets = editor.columns.filter((each) => each.id !== column.id)
  const [chosen, setChosen] = React.useState(
    targets[Math.max(index - 1, 0)]?.id,
  )
  // Вибрану колонку міг тим часом видалити хтось інший: нову вибирає людина, а не вікно.
  const target = targets.find((each) => each.id === chosen)
  const items = targets.map((each) => ({ value: each.id, label: each.label }))
  return (
    <ConfirmDialog
      open
      destructive
      lockWhileBusy
      title={t("board.columns.deleteTitle", { column: column.label })}
      description={
        <>
          {t("board.columns.deleteDescription")}
          {column.total ? (
            <>
              {" "}
              {t("board.columns.deleteCount", {
                value: format.number(column.total),
              })}
            </>
          ) : null}
        </>
      }
      confirmLabel={t("board.columns.delete")}
      onClose={() => {
        editor.stopDelete(column.id)
      }}
      onConfirm={async () => {
        if (!target) {
          setError(
            t(
              targets.length
                ? "board.columns.deleteToGone"
                : "board.columns.lastReason",
            ),
          )
          return
        }
        setError(undefined)
        const result = await editor.remove(column, target)
        if (typeof result === "object") setError(result.error)
        if (result !== "saved") return
        editor.show(target.id)
        editor.stopDelete(target.id)
      }}
      // Фокус повертає `stopDelete`: після рендеру колонок.
      returnFocus={() => false}
      body={
        <Field>
          <FieldLabel htmlFor={id}>{t("board.columns.deleteTo")}</FieldLabel>
          <Select
            items={items}
            value={target?.id ?? null}
            onValueChange={(next: string | null, { reason }) => {
              // Вибраний пункт зник — Base UI сам повертає початковий: такого вибору людина не робила.
              if (!next || (reason === "none" && !target)) return
              setChosen(next)
              setError(undefined)
            }}
          >
            <SelectTrigger id={id} className="w-full">
              <SelectValue placeholder={t("board.columns.deleteToChoose")} />
            </SelectTrigger>
            <SelectContent>
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {error ? <FieldError>{error}</FieldError> : null}
        </Field>
      }
    />
  )
}
