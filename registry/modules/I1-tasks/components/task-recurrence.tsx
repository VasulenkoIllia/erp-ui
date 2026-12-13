import { useCallback, useEffect, useMemo } from "react"
import { useWatch, type UseFormReturn } from "react-hook-form"
import type { z } from "zod"

import type { RecordFormItem } from "@/components/erp/record-form"
import {
  RecurrenceEditor,
  useRecurrenceMessages,
} from "@/components/erp/recurrence-editor"
import { RecurrenceSummary } from "@/components/erp/recurrence-summary"
import { useCompanyToday } from "@/hooks/use-company-today"
import { parseRecurrenceRule, type Recurrence } from "@/lib/recurrence"
import {
  isRecurrenceUntilBeforeStart,
  recurrenceDraft,
  recurrenceDraftSchema,
  recurrenceFromDraft,
  recurrenceRuleOfDraft,
  type RecurrenceDraft,
} from "@/lib/recurrence-draft"

import { RECURRENCE, type Task } from "../contract"
import { useTasksT } from "../use-tasks-t"
import type { CommonFormValues } from "./form-parts"

/**
 * Поле «Повтор» форми задачі (ADR-0104, ADR-0115): редактор `erp/recurrence-editor` з першим строком серії.
 * Новий повтор починається зі строку у формі, збережений тримає свій `start`: перенесення строку однієї задачі
 * розкладу не зсуває. Повтор без строку — помилка біля строку; наступну задачу створює сервер, коли цю закриють.
 * Запит бере перший день і пояс із запису, до якого йде зміна (`target` форми): після «Зберегти мої зміни» —
 * зі збереженого зараз, щоб чужий повтор не почався з іншого дня.
 */

/** Значення форми задачі: спільні поля, назва й чернетка повтору. */
export type TaskFormValues = CommonFormValues & {
  title: string
  recurrence: RecurrenceDraft
}

const UNTIL_FIELD = `${RECURRENCE}.until` as const

/** Перший строк серії: збережений повтор — свій, новий — строк у формі. */
const startOf = (task: Task | undefined, dueDate: string) =>
  task?.recurrence?.start ?? dueDate

/** Пояс правила: збереженого повтору, а для нового — `fallback` (компанії, людини чи браузера). */
const zoneOf = (task: Task | undefined, fallback: string) =>
  task?.recurrence?.timeZone ?? fallback

/** Пояс нового повтору: компанії, людини, браузера. */
function useNewRecurrenceZone(): string {
  const { timeZone } = useCompanyToday()
  return timeZone ?? new Intl.DateTimeFormat().resolvedOptions().timeZone
}

/**
 * Повтор у запиті — лише змінений: `null` — «Не повторювати». Перший день і пояс — збереженого повтору
 * запису `target`, а новий починається зі строку у формі.
 */
export function taskRecurrencePayload(
  values: Pick<TaskFormValues, "dueDate" | "recurrence">,
  keys: readonly string[],
  target: Task | undefined,
  fallbackZone: string,
): { recurrence?: Recurrence | null } {
  if (!keys.includes(RECURRENCE)) return {}
  return {
    [RECURRENCE]: recurrenceFromDraft(values.recurrence, {
      start: startOf(target, values.dueDate),
      timeZone: zoneOf(target, fallbackZone),
    }),
  }
}

/** Схема, значення, запит і поле повтору для форми задачі. */
export function useTaskRecurrence(task: Task | undefined) {
  const t = useTasksT()
  const messages = useRecurrenceMessages()
  const newZone = useNewRecurrenceZone()
  const timeZone = zoneOf(task, newZone)
  const schema = useMemo(() => recurrenceDraftSchema(messages), [messages])
  const needsDue = t("task.form.recurrenceNeedsDue")
  /** Перевірки, що бачать і строк, і повтор: для `superRefine` схеми форми. */
  const refine = useCallback(
    (
      values: Pick<TaskFormValues, "dueDate" | "recurrence">,
      context: z.RefinementCtx,
    ) => {
      if (values.recurrence.frequency === "none") return
      if (!values.dueDate)
        context.addIssue({
          code: "custom",
          path: ["dueDate"],
          message: needsDue,
        })
      const start = startOf(task, values.dueDate)
      if (isRecurrenceUntilBeforeStart(values.recurrence, start))
        context.addIssue({
          code: "custom",
          path: [RECURRENCE, "until"],
          message: messages.untilBeforeStart(start),
        })
    },
    [task, needsDue, messages],
  )
  const toDraft = useCallback(
    (record: Task | undefined) =>
      recurrenceDraft(
        record?.recurrence ?? null,
        startOf(record, record?.dueDate ?? ""),
      ),
    [],
  )
  const payload = (
    values: TaskFormValues,
    keys: readonly string[],
    target: Task | undefined,
  ) => taskRecurrencePayload(values, keys, target, newZone)
  const item = (
    form: UseFormReturn<TaskFormValues>,
    label: string,
  ): RecordFormItem => ({
    id: RECURRENCE,
    label,
    description: t("task.form.recurrenceHint"),
    wide: true,
    render: (props) => (
      <TaskRecurrenceInput
        {...props}
        form={form}
        task={task}
        timeZone={timeZone}
      />
    ),
    text: (value) => (
      <DraftText
        draft={value as RecurrenceDraft}
        start={startOf(task, form.getValues("dueDate"))}
        timeZone={timeZone}
      />
    ),
  })
  return { schema, refine, toDraft, payload, item }
}

function TaskRecurrenceInput({
  form,
  task,
  timeZone,
  label,
  description,
  className,
}: {
  form: UseFormReturn<TaskFormValues>
  task: Task | undefined
  timeZone: string
  label: string
  description?: string
  className?: string
}) {
  const dueDate = useWatch({ control: form.control, name: "dueDate" })
  const frequency = useWatch({
    control: form.control,
    name: `${RECURRENCE}.frequency`,
  })
  const start = startOf(task, dueDate)
  // Поки повтору немає, дні тижня й число йдуть за строком: «щотижня» одразу пропонує день строку.
  useEffect(() => {
    if (task?.recurrence) return
    if (form.getValues(RECURRENCE).frequency !== "none") return
    form.setValue(RECURRENCE, recurrenceDraft(null, dueDate))
  }, [form, task, dueDate])
  // Помилка «не раніше за перший день» стоїть біля дня кінця: змінився перший день — перевіряємо й її.
  useEffect(() => {
    if (form.getFieldState(UNTIL_FIELD).invalid) void form.trigger(UNTIL_FIELD)
  }, [form, start])
  // «Для повтору вкажіть строк» стоїть біля строку: повтор вимкнули — перевіряємо строк знову.
  useEffect(() => {
    if (form.getFieldState("dueDate").invalid) void form.trigger("dueDate")
  }, [form, frequency])
  return (
    <RecurrenceEditor
      control={form.control}
      name={RECURRENCE}
      start={start}
      timeZone={timeZone}
      label={label}
      description={description}
      className={className}
    />
  )
}

/** Повтор чернетки реченням: порівняння при конфлікті. */
function DraftText({
  draft,
  start,
  timeZone,
}: {
  draft: RecurrenceDraft
  start: string
  timeZone: string
}) {
  const t = useTasksT()
  if (draft.frequency === "none") return t("task.recurrenceNone")
  if (draft.frequency === "custom") return draft.custom
  return (
    <RecurrenceSummary
      rule={recurrenceRuleOfDraft(draft)}
      context={{ start, timeZone }}
      preview={0}
    />
  )
}

/** Повтор на картці реченням; правило поза підмножиною кіта — як прийшло з сервера. */
export function TaskRecurrenceText({ recurrence }: { recurrence: Recurrence }) {
  const rule = parseRecurrenceRule(recurrence.rule, recurrence)
  if (!rule) return <code className="break-all">{recurrence.rule}</code>
  return <RecurrenceSummary rule={rule} context={recurrence} preview={0} />
}
