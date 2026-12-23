import { useMemo, useRef, useState, type RefObject } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { DateInput, TimeInput } from "@/registry/erp/date-input"
import { EventCalendar } from "@/registry/erp/event-calendar"
import { FormField } from "@/registry/erp/form-field"
import { SegmentedControl } from "@/registry/erp/segmented-control"
import type { CalendarSlot } from "@/registry/lib/calendar-events"
import { isCalendarDate, isTime } from "@/registry/lib/dates"
import { Button } from "@/registry/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/registry/ui/dialog"
import { Input } from "@/registry/ui/input"

import { Section } from "./Section"
import {
  demoMeetings,
  TIME_ZONE,
  toMeeting,
  useLightBoardsT,
  type NewMeeting,
} from "./light-boards-model"

const RIGHTS = ["allowed", "denied"] as const
type Right = (typeof RIGHTS)[number]

const noop = () => undefined

/** Календар легкого набору: клік по порожньому дню чи годині й «Нова зустріч» відкривають форму проекту. */
export function MeetingsSection() {
  const t = useLightBoardsT()
  const [meetings, setMeetings] = useState(demoMeetings)
  const [right, setRight] = useState<Right>("allowed")
  const [slot, setSlot] = useState<CalendarSlot | null>(null)
  const opener = useRef<HTMLElement | null>(null)
  return (
    <Section
      title={t("calendar.title")}
      description={t("calendar.description")}
    >
      <SegmentedControl<Right>
        aria-label={t("calendar.rightLabel")}
        value={right}
        onValueChange={setRight}
        options={RIGHTS.map((value) => ({
          value,
          label: t(`calendar.rights.${value}`),
        }))}
      />
      <EventCalendar
        label={t("calendar.label")}
        events={meetings}
        timeZone={TIME_ZONE}
        onRangeChange={noop}
        onMove={(meeting, move) => {
          setMeetings((current) =>
            current.map((each) =>
              each.id === meeting.id ? { ...each, ...move } : each,
            ),
          )
        }}
        createLabel={t("calendar.create")}
        createDenied={right === "denied" ? t("calendar.denied") : undefined}
        onCreate={(next) => {
          // Фокус зараз на кнопці календаря: туди форма поверне його після закриття.
          opener.current = document.activeElement as HTMLElement | null
          setSlot(next)
        }}
      />
      {slot ? (
        <MeetingForm
          slot={slot}
          finalFocus={opener}
          onClose={() => {
            setSlot(null)
          }}
          onCreate={(meeting) => {
            setMeetings((current) => [...current, toMeeting(meeting)])
            setSlot(null)
          }}
        />
      ) : null}
    </Section>
  )
}

function MeetingForm({
  slot,
  finalFocus,
  onClose,
  onCreate,
}: {
  slot: CalendarSlot
  finalFocus: RefObject<HTMLElement | null>
  onClose: () => void
  onCreate: (meeting: NewMeeting) => void
}) {
  const t = useLightBoardsT()
  const schema = useMemo(
    () =>
      z.object({
        title: z.string().trim().min(1, t("form.titleRequired")),
        date: z.string().refine(isCalendarDate, t("form.dateRequired")),
        time: z
          .string()
          .refine((value) => !value || isTime(value), t("form.timeInvalid")),
      }),
    [t],
  )
  const form = useForm({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: { title: "", date: slot.date, time: slot.time },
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
          onSubmit={(event) => {
            void form.handleSubmit(onCreate)(event)
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("form.heading")}</DialogTitle>
            <DialogDescription>
              {t(slot.allDay ? "form.allDay" : "form.description")}
            </DialogDescription>
          </DialogHeader>
          <FormField
            control={form.control}
            name="title"
            label={t("form.title")}
            render={({ field, control }) => <Input {...field} {...control} />}
          />
          <FormField
            control={form.control}
            name="date"
            label={t("form.date")}
            render={({ field: { onChange, ...field }, control }) => (
              <DateInput {...field} {...control} onValueChange={onChange} />
            )}
          />
          <FormField
            control={form.control}
            name="time"
            label={t("form.time")}
            render={({ field: { onChange, ...field }, control }) => (
              <TimeInput {...field} {...control} onValueChange={onChange} />
            )}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("form.cancel")}
            </Button>
            <Button type="submit">{t("form.submit")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
