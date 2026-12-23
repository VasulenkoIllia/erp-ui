import * as React from "react"
import { PinIcon } from "lucide-react"
import { toast } from "sonner"

import { usePinState, type PinApi } from "@/registry/hooks/use-pin-state"
import { useRequest } from "@/registry/hooks/use-request"
import type { DataTableColumn } from "@/registry/lib/data-table-core"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukLists } from "@/registry/lib/i18n-uk-lists"
import type { RequestFailure } from "@/registry/lib/request-failure"
import { cn } from "@/registry/lib/utils"
import { Button } from "@/registry/ui/button"

/**
 * Закріплення запису вгорі списку для проекту зі своїм сервером (ADR-0024, ADR-0120): кнопка-перемикач
 * (`aria-pressed`) у рядку списку чи в шапці картки й колонка таблиці. Без ra-core; на шарі даних кіта — тонка
 * обгортка `erp/pin-toggle`.
 *
 *   <PinButton recordId={row.id} pinned={row.pinned} name={row.name} onPinnedChange={(pinned) => savePin(row.id, pinned)} />
 *
 * - `onPinnedChange` зберігає й перечитує список: закріплені першим блоком ставить сервер (порядок для малого списку
 *   на клієнті — `pinnedFirst` з lib/pins). Поки запит іде — вибраний стан, повторне натискання нічого не робить.
 * - Відмова — `RequestFailure` чи кинута помилка: сповіщення «Не вдалося змінити закріплення: …», кнопка — як було.
 *   Тож збій самого перечитування сюди не пускайте (`reload().catch(…)`): закріплення вже збережено.
 *   Свою межу («не більше 10») проект повертає текстом: `{ kind: "message", message }`.
 * - Назва кнопки не змінюється зі станом (W3C APG Button): стан — `aria-pressed` і заповнена шпилька.
 * - Якщо кнопка мала фокус, після зміни він іде за записом — на його кнопку на новому місці (сторінка прокручується до
 *   неї лише після клавіатури). Нова кнопка — це новий компонент: таблиця монтує вміст рядка за `getRowId`.
 */

/** Ключ колонки закріплення: розширення модуля ховає чи переставляє її за ним (ADR-0020). */
export const PIN_COLUMN_ID = "pin"
const PIN_COLUMN_REM = 2.75
/** Скільки після відповіді й перечитування нова кнопка того самого запису ще може забрати фокус. */
const REFOCUS_MS = 1000

/**
 * Кнопка запису, що мала фокус під час зміни: нова кнопка того самого запису забирає фокус. Поки
 * запит і перечитування йдуть — без межі часу (повільний сервер), після них — ще `REFOCUS_MS` на
 * рендер; невдача скасовує. Один на застосунок, як і фокус.
 */
let refocus: { key: string; until: number; scroll: boolean } | null = null

/** Фокус із клавіатури (`:focus-visible`); середовище без цього селектора — ні. */
function hasVisibleFocus(element: Element): boolean {
  try {
    return element.matches(":focus-visible")
  } catch {
    return false
  }
}

/** `icon` — у рядку списку (назва кнопки — з назвою запису), `button` — у шапці картки, з підписом. */
export type PinButtonVariant = "icon" | "button"

/** Вигляд кнопки й фокус, що йде за записом; стан і запит — `pin`. */
export function PinButtonView({
  pin,
  saved,
  recordKey,
  name,
  variant = "icon",
  className,
}: {
  pin: PinApi
  /** Що зберіг сервер: його зміна означає нове місце рядка. */
  saved: boolean
  /** Чий запис: за ним фокус знаходить кнопку на новому місці. */
  recordKey: readonly string[]
  name: string
  variant?: PinButtonVariant
  className?: string
}) {
  const t = useErpUiT(ukLists)
  const ref = React.useRef<HTMLButtonElement>(null)
  // Не нульовий символ-роздільник: CLI shadcn при встановленні пише його справжнім NUL, і git бачить
  // файл двійковим.
  const key = JSON.stringify(recordKey)

  // `saved` — і для кнопки, яку React лише переставив: перестановка теж забирає фокус.
  React.useLayoutEffect(() => {
    const token = refocus
    if (token?.key !== key || Date.now() > token.until) return
    const active = document.activeElement
    if (active && active !== document.body) return
    refocus = null
    ref.current?.focus({ preventScroll: !token.scroll })
  }, [key, saved])

  const withText = variant === "button"
  const shape = withText
    ? ({
        variant: pin.pinned ? "secondary" : "outline",
        size: "default",
      } as const)
    : ({ variant: "ghost", size: "icon-sm" } as const)
  return (
    <Button
      ref={ref}
      type="button"
      {...shape}
      aria-pressed={pin.pinned}
      aria-label={withText ? undefined : t("pins.pin", { name })}
      aria-busy={pin.isPending || undefined}
      data-slot="pin-toggle"
      className={cn(pin.isPending && "opacity-70", className)}
      onClick={() => {
        const button = ref.current
        if (pin.isPending || !button) return
        if (document.activeElement === button)
          refocus = {
            key,
            until: Number.POSITIVE_INFINITY,
            scroll: hasVisibleFocus(button),
          }
        void pin.toggle().then((done) => {
          if (refocus?.key !== key) return
          if (done) refocus.until = Date.now() + REFOCUS_MS
          else refocus = null
        })
      }}
    >
      <PinIcon
        aria-hidden
        fill={pin.pinned ? "currentColor" : "none"}
        className={pin.pinned ? "text-primary" : "text-muted-foreground"}
      />
      {withText ? t("pins.action") : null}
    </Button>
  )
}

export interface PinButtonProps {
  recordId: string | number
  /** Запис закріплено — з відповіді сервера. */
  pinned: boolean
  /** Назва запису: у назві кнопки в рядку й в оголошенні після зміни. */
  name: string
  /** Зберегти на сервері й перечитати список. */
  onPinnedChange: (
    pinned: boolean,
  ) => Promise<RequestFailure | undefined | void>
  variant?: PinButtonVariant
  className?: string
}

/** Стан — на запис: та сама шапка картки для іншого запису починає з його стану, а не з незавершеного запиту. */
export function PinButton(props: PinButtonProps) {
  return <RecordPinButton key={props.recordId} {...props} />
}

function RecordPinButton({
  recordId,
  pinned,
  name,
  onPinnedChange,
  variant,
  className,
}: PinButtonProps) {
  const t = useErpUiT(ukLists)
  const send = useRequest()
  const pin = usePinState({
    saved: pinned,
    version: pinned,
    name,
    save: async (next) => {
      const outcome = await send("pin request", () => onPinnedChange(next))
      if (outcome.status === "failed")
        toast.error(t("pins.failed", { message: outcome.message }))
      return outcome.status === "done"
    },
  })
  return (
    <PinButtonView
      pin={pin}
      saved={pinned}
      recordKey={[String(recordId)]}
      name={name}
      variant={variant}
      className={className}
    />
  )
}

/** Колонка закріплення: перша, липка разом із назвою, на телефоні — дія картки. */
export function pinColumn<T>(
  header: string,
  cell: (row: T) => React.ReactNode,
): DataTableColumn<T> {
  return {
    id: PIN_COLUMN_ID,
    header,
    headerHidden: true,
    cell,
    minWidth: PIN_COLUMN_REM,
    grow: 0,
    sticky: true,
    card: "actions",
  }
}

/**
 * Колонка `PinButton` для `DataTable`. `button` дає пропси кнопки рядка; стабільна між рендерами (`useCallback`), як і
 * колонки: інакше таблиця перебудовує їх на кожен рендер.
 */
export function usePinButtonColumn<T>(
  button: (row: T) => PinButtonProps,
): DataTableColumn<T> {
  const t = useErpUiT(ukLists)
  const header = t("pins.column")
  return React.useMemo(
    () => pinColumn<T>(header, (row) => <PinButton {...button(row)} />),
    [header, button],
  )
}
