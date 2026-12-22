import * as React from "react"
import type { Identifier } from "@/registry/lib/ra-core"

import {
  PIN_COLUMN_ID,
  PinButtonView,
  pinColumn,
  type PinButtonVariant,
} from "@/registry/erp/pin-button"
import { usePin } from "@/registry/hooks/use-pin"
import type { DataTableColumn } from "@/registry/lib/data-table-core"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukLists } from "@/registry/lib/i18n-uk-lists"
import { isPinned, type PinnableRecord } from "@/registry/lib/pins"

/**
 * Закріплення запису вгорі списку (SPEC §7 List Report; ADR-0024, lib/pins): кнопка-перемикач
 * (`aria-pressed`) у рядку списку чи в шапці картки й колонка для List Report.
 *
 * - Закріплення особисте: інші користувачі його не бачать. Закріплені стоять першим блоком списку
 *   в порядку закріплення; порядок дає сервер.
 * - Назва кнопки не змінюється зі станом (W3C APG Button): стан — `aria-pressed` і заповнена шпилька.
 * - Після зміни запис перечитується й стає на нове місце. Якщо кнопка мала фокус, фокус іде за
 *   записом — на його кнопку на новому місці (сторінка прокручується до неї лише після клавіатури:
 *   клік мишею не кидає сторінку вгору); запису не видно (інша сторінка, поза вікном прокрутки) —
 *   грід лишає фокус на тому самому місці (hooks/use-grid-keyboard). Нова кнопка — це новий
 *   компонент: рядок таблиці й картка монтують вміст за id запису (erp/data-table-cells, -cards).
 * - Вигляд — `erp/pin-button`; там же кнопка для проекту зі своїм сервером (ADR-0120).
 */

export { PIN_COLUMN_ID }

export interface PinToggleProps {
  /** Ресурс API: `organizations`. */
  resource: string
  record: { id: Identifier } & PinnableRecord
  /** Назва запису: у назві кнопки в рядку й в оголошенні після зміни. */
  name: string
  /** `icon` — у рядку списку (назва кнопки — з назвою запису), `button` — у шапці картки, з підписом. */
  variant?: PinButtonVariant
  className?: string
}

export function PinToggle({
  resource,
  record,
  name,
  variant,
  className,
}: PinToggleProps) {
  const pin = usePin(resource, record, name)
  return (
    <PinButtonView
      pin={pin}
      saved={isPinned(record)}
      recordKey={[resource, String(record.id)]}
      name={name}
      variant={variant}
      className={className}
    />
  )
}

/**
 * Колонка закріплення для List Report: перша, липка разом із назвою, на телефоні — дія картки.
 * Модуль ставить її у свій список колонок, тож розширення проекту може її сховати (бекенд без
 * закріплення, ADR-0021) чи переставити за ключем `pin`. `name` — назва запису для кнопки
 * («Закріпити вгорі: ТОВ «Ромашка»»); стабільна між рендерами, як і колонки.
 */
export function usePinColumn<T extends { id: Identifier } & PinnableRecord>({
  resource,
  name,
}: {
  resource: string
  name: (row: T) => string
}): DataTableColumn<T> {
  const t = useErpUiT(ukLists)
  const header = t("pins.column")
  return React.useMemo(
    () =>
      pinColumn<T>(header, (row) => (
        <PinToggle resource={resource} record={row} name={name(row)} />
      )),
    [header, resource, name],
  )
}
