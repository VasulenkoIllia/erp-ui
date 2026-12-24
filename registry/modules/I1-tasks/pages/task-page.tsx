import { useAuthenticated } from "@/lib/ra-core"
import { useRef, useState } from "react"
import { useParams } from "react-router"

import { AccessButton } from "@/components/erp/access-button"
import { EditLockNotice } from "@/components/erp/edit-lock-notice"
import { PageSkeleton } from "@/components/erp/page-state"
import { PinToggle } from "@/components/erp/pin-toggle"
import type { RecordField } from "@/components/erp/record-header"
import { RecordHistory } from "@/components/erp/record-history"
import { BackToList } from "@/components/erp/record-link"
import { StatusBadge } from "@/components/erp/status-badge"
import {
  ObjectPage,
  useRecordSlots,
  type ObjectPageAction,
  type ObjectPageHeader,
  type ObjectPageSectionItem,
} from "@/components/templates/object-page"
import { Badge } from "@/components/ui/badge"
import { useCardRecord } from "@/hooks/use-card-record"
import { useCompanyToday } from "@/hooks/use-company-today"
import { useEditLock, type EditLock } from "@/hooks/use-edit-lock"
import { useHistoryRefresh } from "@/hooks/use-history-refresh"
import { usePageHeading } from "@/hooks/use-page-heading"
import { useExtensionFields } from "@/lib/extension-fields"
import {
  applyKeyedChanges,
  mapKeyedChanges,
  type KeyedChanges,
} from "@/lib/extensions"

import { DueDate } from "../components/due-date"
import { TaskFormDialog, usePreloadForm } from "../components/form-dialogs"
import { NextTaskLink } from "../components/next-task"
import { TasksDeleteAction } from "../components/record-delete"
import { useRecordFields } from "../components/record-fields"
import { useTaskStatuses } from "../components/statuses"
import { taskTitle } from "../components/task-columns"
import { TaskRecurrenceText } from "../components/task-recurrence"
import { useLeaveIfHidden } from "../components/visibility"
import { isPersonalTask, TASKS, type Task } from "../contract"
import type { TaskActionId, TaskFieldId, TaskSectionId } from "../extension"
import { useTasksModule } from "../module-context"
import { useTasksT } from "../use-tasks-t"

/**
 * Картка задачі на шаблоні Object Page (SPEC §7; ADR-0019): етап, «Віха», проект, відповідальний, строк,
 * повтор і наступна задача повтору (ADR-0115) у шапці, «Опис», секції розширення; праворуч — стрічка зі слота `aside` (нотатки й справи, ADR-0054),
 * без неї — «Історія» з журналу аудиту. «Змінити» — форма в діалозі (ADR-0026) з блокуванням (ADR-0051).
 */
export function TaskPage() {
  const { id = "" } = useParams()
  // Без сесії ra-core перенаправить на вхід і повернеться сюди після входу.
  const { isPending } = useAuthenticated()
  return isPending ? <PageSkeleton rows={4} /> : <TaskCard key={id} id={id} />
}

function TaskCard({ id }: { id: string }) {
  const t = useTasksT()
  const { extension, paths } = useTasksModule()
  const leaveIfHidden = useLeaveIfHidden()
  const card = useCardRecord<Task>(TASKS, id)
  const task = card.record
  useHistoryRefresh(task?.version)
  const heading = usePageHeading(
    task?.title ?? t("task.title"),
    !card.isPending || card.pageError !== undefined,
  )
  const slots = useRecordSlots({
    record: task,
    resource: TASKS,
    sections: extension.tasks?.sections,
    actions: extension.tasks?.actions,
    aside: extension.tasks?.aside,
  })
  const [isEditing, setEditing] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  usePreloadForm("task", "update")
  const lock = useEditLock({
    resource: TASKS,
    id,
    enabled: extension.tasks?.editLock !== false,
  })
  const header = useTaskHeader(task, slots.actions, lock, (target) => {
    opener.current = target
    void lock.acquire().then((acquired) => {
      if (acquired) setEditing(true)
    })
  })
  const sections: (ObjectPageSectionItem & { id: TaskSectionId })[] = task
    ? [
        {
          id: "description",
          title: t("task.sections.description"),
          content: task.description ? (
            <p className="whitespace-pre-line">{task.description}</p>
          ) : (
            <p className="text-muted-foreground">{t("task.noDescription")}</p>
          ),
        },
      ]
    : []
  return (
    <>
      <ObjectPage
        title={t("task.title")}
        headingRef={heading}
        back={<BackToList to={paths.tasks} label={t("task.back")} />}
        isPending={card.isPending}
        error={card.pageError}
        onRetry={card.retry}
        header={header}
        notice={<EditLockNotice holder={lock.holder} />}
        sections={applyKeyedChanges(sections, slots.sections)}
        // Бекенд без журналу змін — картка без «Історії» (`history: false` у розширенні).
        aside={
          slots.aside ??
          (extension.tasks?.history === false
            ? undefined
            : {
                label: t("task.history"),
                content: (
                  <RecordHistory
                    target={{ type: TASKS, id, name: task?.title }}
                  />
                ),
              })
        }
      />
      {isEditing && task ? (
        <TaskFormDialog
          task={task}
          finalFocus={opener}
          onClose={() => {
            setEditing(false)
            lock.release()
          }}
          onSaved={(saved) => {
            setEditing(false)
            lock.release()
            leaveIfHidden.task(saved, paths.tasks)
          }}
        />
      ) : null}
    </>
  )
}

/**
 * Шапка: назва, етап, «Особиста», «Віха», проект, відповідальний, строк, повтор, наступна задача й поля
 * розширення. «Повтор» і «Наступна задача» — лише коли вони є.
 */
function useTaskHeader(
  task: Task | undefined,
  slotActions: KeyedChanges<ObjectPageAction, TaskActionId> | undefined,
  lock: EditLock,
  onEdit: (opener: HTMLElement) => void,
): ObjectPageHeader | undefined {
  const t = useTasksT()
  const { extension } = useTasksModule()
  const statuses = useTaskStatuses()
  const { today } = useCompanyToday()
  const extensionFields = useExtensionFields(extension.tasks?.fields)
  const { project, responsible } = useRecordFields()
  if (!task) return undefined
  const fields: (RecordField & { id: TaskFieldId })[] = [
    isPersonalTask(task)
      ? {
          id: "projectId",
          label: t("task.fields.projectId"),
          value: t("task.personalHint"),
        }
      : project.headerField(task),
    responsible.headerField(task),
    {
      id: "dueDate",
      label: t("task.fields.dueDate"),
      value: (
        <DueDate dueDate={task.dueDate} status={task.status} today={today} />
      ),
    },
    ...(task.recurrence
      ? [
          {
            id: "recurrence" as const,
            label: t("task.fields.recurrence"),
            value: <TaskRecurrenceText recurrence={task.recurrence} />,
          },
        ]
      : []),
    ...(task.nextTaskId
      ? [
          {
            id: "nextTaskId" as const,
            label: t("task.fields.nextTaskId"),
            value: <NextTaskLink id={task.nextTaskId} />,
          },
        ]
      : []),
  ]
  const actions: (ObjectPageAction & { id: TaskActionId })[] = [
    {
      id: "edit",
      node: (
        <AccessButton
          resource={TASKS}
          action="update"
          icon="edit"
          label={t("task.edit")}
          deniedReason={t("task.editDenied")}
          record={task}
          lockReason={lock.reason}
          busy={lock.isAcquiring}
          onClick={(event) => {
            onEdit(event.currentTarget)
          }}
        />
      ),
    },
    {
      id: "pin",
      node: (
        <PinToggle
          resource={TASKS}
          record={task}
          name={taskTitle(task)}
          variant="button"
        />
      ),
    },
    {
      id: "delete",
      node: (
        <TasksDeleteAction
          entity="task"
          record={task}
          lockReason={lock.reason}
        />
      ),
    },
  ]
  return {
    title: task.title,
    status: (
      <span className="flex flex-wrap items-center gap-2">
        <StatusBadge status={statuses.byId.get(task.status) ?? task.status} />
        {isPersonalTask(task) ? (
          <Badge variant="outline">{t("task.personal")}</Badge>
        ) : null}
        {task.milestone ? (
          <Badge variant="outline">{t("task.milestone")}</Badge>
        ) : null}
      </span>
    ),
    fields: applyKeyedChanges(
      fields,
      mapKeyedChanges(extension.tasks?.recordFields, (field) =>
        extensionFields.displayEntry(field, task),
      ),
    ),
    actions: applyKeyedChanges(actions, slotActions),
  }
}
