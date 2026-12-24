import * as React from "react"

import { DeniedAction } from "@/registry/erp/permission-gate"
import {
  useRecordAccess,
  type RecordDenialText,
} from "@/registry/hooks/use-record-access"
import { ACTION_ICONS } from "@/registry/lib/icons"
import { Button } from "@/registry/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/registry/ui/tooltip"

/**
 * Кнопка дії з правом `<ресурс>:<дія>` (ADR-0014): «Створити задачу» в шапці списку, «Змінити» в шапці
 * картки, коли форма відкривається діалогом (для сторінки форми — `AccessLink`). Без права чи з
 * позначкою сервера на записі (`deniedActions`, ADR-0037) — неактивна з причиною (SPEC §8.4); поки
 * права невідомі — нічого.
 *
 * Поки запис редагує інша людина (`useEditLock`, ADR-0051), кнопка та сама, лише неактивна з причиною:
 * блокування приходить подією каналу, і фокус на кнопці не має пропасти разом із нею.
 *
 *   <AccessButton resource="tasks" action="update" record={task} icon="edit" label="Змінити"
 *     deniedReason="Немає права змінювати задачі" lockReason={lock.reason} onClick={edit} />
 */
export function AccessButton({
  resource,
  action,
  icon,
  label,
  deniedReason,
  onClick,
  variant = "outline",
  record,
  moduleText,
  lockReason,
  busy = false,
  ref,
}: {
  resource: string
  /** Дія прав: `create`, `update` чи своя дія модуля (`convert`, ADR-0117); підказка редактора — для звичних двох. */
  action: "create" | "update" | (string & {})
  icon: keyof typeof ACTION_ICONS
  label: string
  /** Причина без права ролі словами модуля: «Немає права змінювати задачі». */
  deniedReason: string
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void
  variant?: "default" | "outline"
  /** Запис, над яким дія: його позначка сервера теж забороняє дію. */
  record?: unknown
  /** Слова модуля для кодів позначки сервера (`useRecordAccess`). */
  moduleText?: RecordDenialText | undefined
  /** Запис редагує інша людина: кнопка неактивна з цією причиною. */
  lockReason?: string | undefined
  /** Поки береться блокування чи зберігається інша зміна — неактивна, фокус лишається на ній. */
  busy?: boolean
  /** Сюди повертається фокус, коли елемента, з якого відкрили діалог, уже немає. */
  ref?: React.Ref<HTMLButtonElement>
}) {
  const access = useRecordAccess({ resource, action, record, moduleText })
  const describedBy = React.useId()
  const Icon = ACTION_ICONS[icon]
  if (access.isPending) return null
  if (!access.canAccess)
    return (
      <DeniedAction
        reason={access.recordReason ?? deniedReason}
        variant={variant}
      >
        <Icon aria-hidden />
        {label}
      </DeniedAction>
    )
  const isLocked = lockReason !== undefined
  return (
    <Tooltip disabled={!isLocked}>
      <TooltipTrigger
        render={
          <Button
            ref={ref}
            variant={variant}
            disabled={busy || isLocked}
            focusableWhenDisabled
            aria-describedby={isLocked ? describedBy : undefined}
            onClick={onClick}
          />
        }
      >
        <Icon aria-hidden />
        {label}
      </TooltipTrigger>
      {isLocked ? <TooltipContent>{lockReason}</TooltipContent> : null}
      {isLocked ? (
        <span id={describedBy} className="sr-only">
          {lockReason}
        </span>
      ) : null}
    </Tooltip>
  )
}
