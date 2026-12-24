import * as React from "react"
import { PlusIcon } from "lucide-react"
import { toast } from "sonner"

import { useErpUiT } from "@/registry/lib/i18n"
import { ukBoard } from "@/registry/lib/i18n-uk-board"
import { cn } from "@/registry/lib/utils"
import { Button } from "@/registry/ui/button"
import { Input } from "@/registry/ui/input"
import { Spinner } from "@/registry/ui/spinner"

/**
 * Частина erp/kanban: поле назви на дошці (ADR-0100, ADR-0122) — нова картка, нова колонка, нова назва колонки.
 * Ставиться разом з erp/kanban.
 *
 * - `KanbanNameForm`: поле одразу у фокусі, Enter зберігає, Esc у полі скасовує. Помилку видно під полем, введене не
 *   губиться (SPEC §8.3). Порожня назва — «Заповніть це поле» без запиту. Поки йде запит, поле лише для читання, а
 *   повторне натискання нічого не надсилає. Закрити можна й тоді: запит іде далі, відмову покаже сповіщення.
 * - `KanbanNameAdd`: кнопка, що стає цим полем. Після створення поле порожнє й лишається відкритим: наступну назву
 *   можна вводити одразу; «Скасувати» повертає фокус на кнопку (WCAG 2.4.3).
 */

/** Чим скінчилося збереження: `cancelled` — людина передумала (повторний пароль), поле лишається як було. */
export type NameFormResult = "saved" | "cancelled" | { error: string }

interface KanbanNameFormProps {
  /** Підпис поля для скрінрідера. */
  label: string
  initialName?: string
  submitLabel: string
  onSubmit: (name: string) => Promise<NameFormResult>
  onClose: () => void
  /** Після збереження: лишити порожнє поле для наступної назви чи закрити. */
  afterSave: "clear" | "close"
}

export function KanbanNameForm({
  label,
  initialName = "",
  submitLabel,
  onSubmit,
  onClose,
  afterSave,
}: KanbanNameFormProps) {
  const t = useErpUiT(ukBoard)
  const id = React.useId()
  const [name, setName] = React.useState(initialName)
  const [error, setError] = React.useState<string>()
  const [isPending, setPending] = React.useState(false)
  const input = React.useRef<HTMLInputElement>(null)
  // Форму закрили, поки йшов запит: під полем відмову вже не показати.
  const isOpen = React.useRef(false)
  React.useLayoutEffect(() => {
    isOpen.current = true
    input.current?.focus()
    input.current?.select()
    return () => {
      isOpen.current = false
    }
  }, [])

  const submit = async () => {
    if (isPending) return
    const value = name.trim()
    if (!value) {
      setError(t("validation.required"))
      input.current?.focus()
      return
    }
    setPending(true)
    const result = await onSubmit(value)
    if (!isOpen.current) {
      if (typeof result === "object")
        toast.error(
          t("board.nameFailed", { name: value, message: result.error }),
        )
      return
    }
    if (result === "saved" && afterSave === "close") {
      onClose()
      return
    }
    setPending(false)
    setError(typeof result === "object" ? result.error : undefined)
    if (result === "saved") setName("")
    input.current?.focus()
  }

  const errorId = `${id}-error`
  return (
    <form
      noValidate
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Input
        ref={input}
        id={id}
        value={name}
        autoComplete="off"
        readOnly={isPending}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => {
          setName(event.target.value)
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation()
            onClose()
          }
        }}
      />
      {error ? (
        // role="alert": після Enter фокус лишається в полі, і зміну опису скрінрідер не прочитав би.
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" aria-disabled={isPending || undefined}>
          {isPending ? <Spinner aria-hidden /> : null}
          {submitLabel}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          {t("board.quickCreate.cancel")}
        </Button>
      </div>
    </form>
  )
}

export function KanbanNameAdd({
  text,
  openLabel,
  label,
  onCreate,
  compact = false,
}: {
  /** Текст кнопки: «Додати картку». */
  text: string
  /** Повна назва кнопки для скрінрідера, починається з `text` (WCAG 2.5.3). */
  openLabel?: string
  /** Підпис поля для скрінрідера. */
  label: string
  onCreate: (name: string) => Promise<NameFormResult>
  /** Кнопка-іконка, `text` — її назва; поле тоді має свою ширину. */
  compact?: boolean
}) {
  const t = useErpUiT(ukBoard)
  const [isOpen, setOpen] = React.useState(false)
  const opener = React.useRef<HTMLButtonElement>(null)
  // Кнопка з'являється знову на місці поля — фокус іде за нею.
  const focusOpener = React.useRef(false)
  React.useLayoutEffect(() => {
    if (isOpen || !focusOpener.current) return
    focusOpener.current = false
    opener.current?.focus()
  }, [isOpen])
  if (isOpen)
    return (
      <div className={cn(compact && "w-56")}>
        <KanbanNameForm
          label={label}
          submitLabel={t("board.quickCreate.submit")}
          afterSave="clear"
          onSubmit={onCreate}
          onClose={() => {
            focusOpener.current = true
            setOpen(false)
          }}
        />
      </div>
    )
  return (
    <Button
      ref={opener}
      variant="ghost"
      size={compact ? "icon-sm" : "sm"}
      aria-label={compact ? text : openLabel}
      className={compact ? "touch-target relative" : "w-full justify-start"}
      onClick={() => {
        setOpen(true)
      }}
    >
      <PlusIcon aria-hidden />
      {compact ? null : text}
    </Button>
  )
}
