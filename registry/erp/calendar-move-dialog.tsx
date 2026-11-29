import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { z } from "zod"

import {
  DateInput,
  TimeInput,
  useDateIssueText,
} from "@/registry/erp/date-input"
import { FormField, keepFieldFocus } from "@/registry/erp/form-field"
import {
  eventStartParts,
  movedEvent,
  type CalendarEvent,
  type CalendarMove,
} from "@/registry/lib/calendar-events"
import { isTime } from "@/registry/lib/dates"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukCalendar } from "@/registry/lib/i18n-uk-calendar"
import { Button } from "@/registry/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/registry/ui/dialog"

/**
 * Частина erp/event-calendar (лінивий чанк): «Перенести…» — та сама дія, що й перетягування, з клавіатури (WCAG 2.5.7;
 * UI08, ADR-0105). Ставиться разом з erp/event-calendar.
 *
 * - Поля — дата й час початку в поясі користувача; подія на весь день — лише дата. Тривалість та сама.
 * - «Перенести» закриває вікно одразу: календар ставить подію на нове місце й чекає на сервер (як після кидка).
 */

function useMoveSchema(allDay: boolean) {
  const t = useErpUiT(ukCalendar)
  const dateIssue = useDateIssueText()
  return React.useMemo(
    () =>
      z.object({
        // Порожнє поле дати для `dateIssue` не помилка, а тут без дати нікуди переносити.
        date: z
          .string()
          .min(1, t("validation.required"))
          .superRefine((value, context) => {
            const issue = dateIssue(value)
            if (issue) context.addIssue({ code: "custom", message: issue })
          }),
        time: allDay
          ? z.string()
          : z.string().refine(isTime, t("calendar.move.timeRequired")),
      }),
    [allDay, dateIssue, t],
  )
}

export function CalendarMoveDialog({
  event,
  timeZone,
  onMove,
  onClose,
  finalFocus,
}: {
  event: CalendarEvent
  timeZone: string | undefined
  onMove: (move: CalendarMove) => void
  onClose: () => void
  /** Вікно без тригера: куди повернути фокус (подія на новому місці). */
  finalFocus: () => HTMLElement | null
}) {
  const t = useErpUiT(ukCalendar)
  const allDay = Boolean(event.allDay)
  const schema = useMoveSchema(allDay)
  const form = useForm<z.input<typeof schema>>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: eventStartParts(event, timeZone),
  })
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent finalFocus={finalFocus}>
        <form
          noValidate
          className="space-y-4"
          onSubmit={(submit) => {
            void form.handleSubmit(({ date, time }) => {
              onMove(movedEvent(event, date, time, timeZone))
              onClose()
            })(submit)
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("calendar.move.title")}</DialogTitle>
            <DialogDescription>
              {t(
                allDay
                  ? "calendar.move.descriptionAllDay"
                  : "calendar.move.description",
                { title: event.title },
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <FormField
              control={form.control}
              name="date"
              label={t("calendar.move.date")}
              render={({ field: { onChange, ...field }, control }) => (
                <DateInput {...field} {...control} onValueChange={onChange} />
              )}
            />
            {allDay ? null : (
              <FormField
                control={form.control}
                name="time"
                label={t("calendar.move.time")}
                render={({ field: { onChange, ...field }, control }) => (
                  <TimeInput {...field} {...control} onValueChange={onChange} />
                )}
              />
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onMouseDown={keepFieldFocus}
              onClick={onClose}
            >
              {t("calendar.move.cancel")}
            </Button>
            <Button type="submit" onMouseDown={keepFieldFocus}>
              {t("calendar.move.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
