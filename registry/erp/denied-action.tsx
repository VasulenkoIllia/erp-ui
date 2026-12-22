import * as React from "react"

import { Button } from "@/registry/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/registry/ui/tooltip"

/**
 * Дія без права в межах доступного екрана (SPEC §8.4): кнопка видима й у фокусі, але неактивна, а
 * причина — у підказці й для скрінрідера (`aria-describedby`: Tooltip Base UI опису не ставить).
 *
 *   {canApprove ? <Button>Погодити</Button> : <DeniedAction reason="Доступно для ролі «Бухгалтер»">Погодити</DeniedAction>}
 */
export function DeniedAction({
  reason,
  children,
  variant = "outline",
  size,
  className,
  "aria-label": ariaLabel,
}: {
  /** Чому недоступно: «Редагування доступне для ролі «Бухгалтер»». */
  reason: string
  children: React.ReactNode
  /** Назва кнопки-іконки. */
  "aria-label"?: string
  variant?: React.ComponentProps<typeof Button>["variant"]
  size?: React.ComponentProps<typeof Button>["size"]
  className?: string
}) {
  const reasonId = React.useId()
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant={variant}
            size={size}
            disabled
            focusableWhenDisabled
            aria-label={ariaLabel}
            aria-describedby={reasonId}
            className={className}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{reason}</TooltipContent>
      <span id={reasonId} className="sr-only">
        {reason}
      </span>
    </Tooltip>
  )
}
