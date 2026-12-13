import { useCallback, useMemo, type RefObject } from "react"
import { toast } from "sonner"
import { z } from "zod"

import {
  useExtensionForm,
  type ExtensionFormApi,
} from "@/components/erp/extension-field-input"
import {
  RecordFormDialog,
  type RecordFormItem,
} from "@/components/erp/record-form"
import { useRecordForm } from "@/hooks/use-record-form"
import { applyKeyedChanges } from "@/lib/extensions"
import { useErpUiT } from "@/lib/i18n"
import { ukRecords } from "@/lib/i18n-uk-records"

import {
  DEFAULT_TASK_STATUS,
  isPersonalTask,
  PROJECT_ID,
  TASKS,
  taskSchemaFor,
  type Task,
} from "../contract"
import type { TaskFormFieldId } from "../extension"
import { useTasksModule } from "../module-context"
import { useTasksT } from "../use-tasks-t"
import {
  changedFields,
  useCommonItems,
  useCommonSchemas,
  useRecordFormFields,
  type CommonFormValues,
} from "./form-parts"
import { useTaskStatuses } from "./statuses"

/**
 * Форма задачі в діалозі (ADR-0026): створення зі списку чи картки проекту, зміна з картки задачі.
 * Поля модуля — назва, проект (вибір із пошуком на сервері; порожньо — особиста задача, ADR-0114),
 * етап, строк, опис, відповідальний; поля розширення — з `form` розширення проекту.
 */

type TaskFormValues = CommonFormValues & { title: string }

/** Поля модуля, що йдуть у запит як є; проект і відповідальний — поля-записи (`ext.payload`). */
const MODULE_FIELDS = [
  "title",
  "status",
  "dueDate",
  "description",
] as const satisfies readonly TaskFormFieldId[]

/** Назва обов'язкова в контракті: розширення її не ховає. */
const LOCKED_FIELDS: readonly TaskFormFieldId[] = ["title"]

function useTaskFormValues(ext: ExtensionFormApi<TaskFormFieldId>) {
  const toValues = useCallback(
    (task: Task): TaskFormValues => ({
      title: task.title,
      status: task.status,
      dueDate: task.dueDate ?? "",
      description: task.description,
      ...ext.values(task),
    }),
    [ext],
  )
  const emptyValues = (projectId: string | null): TaskFormValues => ({
    title: "",
    status: DEFAULT_TASK_STATUS,
    dueDate: "",
    description: "",
    ...ext.values(),
    [PROJECT_ID]: projectId,
  })
  return { toValues, emptyValues }
}

export interface TaskFormDialogProps {
  /** Задача для зміни; без неї — створення. */
  readonly task?: Task
  /** Проект нової задачі (з картки проекту); без нього — особиста. */
  readonly projectId?: string | null
  readonly onClose: () => void
  readonly onSaved: (task: Task) => void
  /** Куди повернути фокус після закриття: кнопка, що відкрила форму. */
  readonly finalFocus?: RefObject<HTMLElement | null>
}

/** Діалог змонтований, лише поки відкритий: `{editing ? <TaskFormDialog … /> : null}`. */
export function TaskFormDialog({
  task,
  projectId = null,
  onClose,
  onSaved,
  finalFocus,
}: TaskFormDialogProps) {
  const t = useTasksT()
  const kitT = useErpUiT(ukRecords)
  const { extension } = useTasksModule()
  const statuses = useTaskStatuses()
  const changes = extension.tasks?.form
  const recordFields = useRecordFormFields(extension.tasks?.fields, changes, {
    resource: TASKS,
    isNew: !task,
    isPersonal: task ? isPersonalTask(task) : false,
    projectAfter: "title",
    responsibleAfter: "description",
  })
  const ext = useExtensionForm(recordFields.fields, recordFields.changes)
  const common = useCommonSchemas()
  const schema = useMemo(
    () =>
      z.object({
        title: common.title,
        status: common.status,
        dueDate: common.dueDate,
        description: common.description,
        ...ext.shape,
      }),
    [common, ext.shape],
  )
  // Конфлікт: `current` розбирає схема з полями розширення — їх видно в порівнянні.
  const recordSchema = useMemo(
    () => taskSchemaFor(extension.tasks),
    [extension.tasks],
  )
  const { toValues, emptyValues } = useTaskFormValues(ext)
  const state = useRecordForm<TaskFormValues, Task>({
    resource: TASKS,
    record: task,
    schema,
    defaultValues: task ? toValues(task) : emptyValues(projectId),
    recordSchema,
    toPayload: (values, keys) => ({
      ...changedFields(values, MODULE_FIELDS, keys),
      ...ext.payload(values, keys),
    }),
    toValues,
    onSaved: (saved) => {
      toast.success(
        t(task ? "task.form.saved" : "task.form.created", {
          name: saved.title,
        }),
      )
      onSaved(saved)
    },
    onUnchanged: onClose,
  })
  const fieldItems = useCommonItems(state.form.control, statuses, {
    name: "title",
    labels: {
      title: t("task.form.fields.title"),
      status: t("task.form.fields.status"),
      dueDate: t("task.form.fields.dueDate"),
      description: t("task.form.fields.description"),
    },
  })
  const moduleItems: (RecordFormItem & { id: TaskFormFieldId })[] = [
    { ...fieldItems.title, id: "title" },
    { ...fieldItems.status, id: "status" },
    { ...fieldItems.dueDate, id: "dueDate" },
    { ...fieldItems.description, id: "description" },
  ]
  const items = applyKeyedChanges(moduleItems, ext.items(state.form.control), {
    locked: LOCKED_FIELDS,
  })
  return (
    <RecordFormDialog
      onClose={onClose}
      title={t(task ? "task.form.editTitle" : "task.form.createTitle")}
      description={task?.title}
      submitLabel={kitT(task ? "recordForm.save" : "recordForm.create")}
      state={state}
      items={items}
      finalFocus={finalFocus}
    />
  )
}
