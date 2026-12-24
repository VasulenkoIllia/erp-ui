import type * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

import type { CalendarView } from "@/registry/lib/calendar-events"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukCalendar } from "@/registry/lib/i18n-uk-calendar"
import { cn } from "@/registry/lib/utils"
import { Button } from "@/registry/ui/button"

/**
 * Частина erp/event-calendar (лінивий чанк): «Сьогодні», попередній і наступний період, назва періоду й кнопки видів
 * (UI08, ADR-0105). Ставиться разом з erp/event-calendar.
 *
 * - Назва періоду — заголовок `h2` в області `aria-live`: скрінрідер чує новий місяць чи тиждень після переходу.
 * - Вид — кнопки з `aria-pressed` у групі «Вигляд календаря», як перемикач подань списку; з одним видом групи
 *   немає.
 * - Після видів — «Створити», якщо календар дає створювати (erp/calendar-create).
 */

/** Вибраний вид: смужка під підписом (контраст ≥ 3:1, WCAG 1.4.11), у режимі високого контрасту — рамка. */
const PRESSED_MARK =
  "after:absolute after:inset-x-2 after:bottom-1 after:h-0.5 after:rounded-full after:bg-foreground after:opacity-0 aria-pressed:after:opacity-100 forced-colors:aria-pressed:outline-2 forced-colors:aria-pressed:outline-solid"

export interface CalendarToolbarProps {
  view: CalendarView
  views: readonly CalendarView[]
  title: string
  /** Сьогоднішній день уже видно: «Сьогодні» неактивна. */
  isTodayVisible: boolean
  onViewChange: (view: CalendarView) => void
  onToday: () => void
  onPrevious: () => void
  onNext: () => void
  /** Після кнопок видів: «Створити» (erp/calendar-create). */
  action?: React.ReactNode
  className?: string
}

export function CalendarToolbar({
  view,
  views,
  title,
  isTodayVisible,
  onViewChange,
  onToday,
  onPrevious,
  onNext,
  action,
  className,
}: CalendarToolbarProps) {
  const t = useErpUiT(ukCalendar)
  return (
    <div
      data-slot="calendar-toolbar"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3",
        className,
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Button
          variant="outline"
          aria-disabled={isTodayVisible}
          onClick={() => {
            if (!isTodayVisible) onToday()
          }}
        >
          {t("calendar.today")}
        </Button>
        <div className="flex items-center">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t(`calendar.previous.${view}`)}
            onClick={onPrevious}
          >
            <ChevronLeft aria-hidden className="rtl:rotate-180" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t(`calendar.next.${view}`)}
            onClick={onNext}
          >
            <ChevronRight aria-hidden className="rtl:rotate-180" />
          </Button>
        </div>
        <h2
          aria-live="polite"
          aria-atomic
          className="min-w-0 text-lg font-semibold first-letter:uppercase"
        >
          {title}
        </h2>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {views.length > 1 ? (
          <div
            role="group"
            aria-label={t("calendar.views.label")}
            className="flex shrink-0 flex-wrap gap-1"
          >
            {views.map((id) => (
              <Button
                key={id}
                variant={id === view ? "secondary" : "ghost"}
                aria-pressed={id === view}
                className={PRESSED_MARK}
                onClick={() => {
                  if (id !== view) onViewChange(id)
                }}
              >
                {t(`calendar.views.${id}`)}
              </Button>
            ))}
          </div>
        ) : null}
        {action}
      </div>
    </div>
  )
}
