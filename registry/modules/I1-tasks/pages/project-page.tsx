import { useAuthenticated } from "@/lib/ra-core"
import { useRef, useState } from "react"
import { useNavigate, useParams } from "react-router"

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
import { useCardRecord } from "@/hooks/use-card-record"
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
import { projectName } from "../components/project-columns"
import {
  ProjectFormDialog,
  TaskFormDialog,
  usePreloadForm,
} from "../components/form-dialogs"
import { ProjectTasks, ProjectTasksLink } from "../components/project-tasks"
import { TasksDeleteAction } from "../components/record-delete"
import { useRecordFields } from "../components/record-fields"
import { useProjectStatuses } from "../components/statuses"
import { useAnnounceHidden, useLeaveIfHidden } from "../components/visibility"
import { PROJECTS, TASKS, type Project } from "../contract"
import type {
  ProjectActionId,
  ProjectFieldId,
  ProjectSectionId,
} from "../extension"
import { useTasksModule } from "../module-context"
import { useTasksT } from "../use-tasks-t"

/** Яку форму відкрито з картки: зміна проекту чи нова задача в ньому. */
type OpenForm = "project" | "task" | null

/**
 * Картка проекту на шаблоні Object Page (SPEC §7; ADR-0019): статус, відповідальний і строк у шапці,
 * «Віхи» (задачі-віхи за строком, ADR-0115), «Задачі» проекту з «Створити задачу» й переходом до списку з
 * дошкою, «Опис», секції розширення;
 * праворуч — стрічка зі слота `aside`, без неї — «Історія». «Змінити» — форма в діалозі з блокуванням.
 */
export function ProjectPage() {
  const { id = "" } = useParams()
  const { isPending } = useAuthenticated()
  return isPending ? (
    <PageSkeleton rows={4} />
  ) : (
    <ProjectCard key={id} id={id} />
  )
}

function ProjectCard({ id }: { id: string }) {
  const t = useTasksT()
  const { extension, paths } = useTasksModule()
  const navigate = useNavigate()
  const leaveIfHidden = useLeaveIfHidden()
  const announceHidden = useAnnounceHidden()
  const card = useCardRecord<Project>(PROJECTS, id)
  const project = card.record
  useHistoryRefresh(project?.version)
  const heading = usePageHeading(
    project?.name ?? t("project.title"),
    !card.isPending || card.pageError !== undefined,
  )
  const slots = useRecordSlots({
    record: project,
    resource: PROJECTS,
    sections: extension.projects?.sections,
    actions: extension.projects?.actions,
    aside: extension.projects?.aside,
  })
  const [form, setForm] = useState<OpenForm>(null)
  const opener = useRef<HTMLElement | null>(null)
  usePreloadForm("project", "update")
  usePreloadForm("task", "create")
  const lock = useEditLock({
    resource: PROJECTS,
    id,
    enabled: extension.projects?.editLock !== false,
  })
  const header = useProjectHeader(project, slots.actions, lock, (target) => {
    opener.current = target
    void lock.acquire().then((acquired) => {
      if (acquired) setForm("project")
    })
  })
  const sections: (ObjectPageSectionItem & { id: ProjectSectionId })[] = project
    ? [
        {
          id: "milestones",
          title: t("project.sections.milestones"),
          content: <ProjectTasks project={project} milestones />,
        },
        {
          id: "tasks",
          title: t("project.sections.tasks"),
          actions: (
            <div className="flex flex-wrap gap-2">
              <ProjectTasksLink project={project} />
              <AccessButton
                resource={TASKS}
                action="create"
                icon="create"
                label={t("project.tasks.create")}
                deniedReason={t("tasks.createDenied")}
                onClick={(event) => {
                  opener.current = event.currentTarget
                  setForm("task")
                }}
              />
            </div>
          ),
          content: <ProjectTasks project={project} />,
        },
        {
          id: "description",
          title: t("project.sections.description"),
          content: project.description ? (
            <p className="whitespace-pre-line">{project.description}</p>
          ) : (
            <p className="text-muted-foreground">{t("task.noDescription")}</p>
          ),
        },
      ]
    : []
  const closeForm = () => {
    if (form === "project") lock.release()
    setForm(null)
  }
  return (
    <>
      <ObjectPage
        title={t("project.title")}
        headingRef={heading}
        back={<BackToList to={paths.projects} label={t("project.back")} />}
        isPending={card.isPending}
        error={card.pageError}
        onRetry={card.retry}
        header={header}
        notice={<EditLockNotice holder={lock.holder} />}
        sections={applyKeyedChanges(sections, slots.sections)}
        aside={
          slots.aside ??
          (extension.projects?.history === false
            ? undefined
            : {
                label: t("project.history"),
                content: (
                  <RecordHistory
                    target={{ type: PROJECTS, id, name: project?.name }}
                  />
                ),
              })
        }
      />
      {form === "project" && project ? (
        <ProjectFormDialog
          project={project}
          finalFocus={opener}
          onClose={closeForm}
          onSaved={(saved) => {
            closeForm()
            leaveIfHidden.project(saved, paths.projects)
          }}
        />
      ) : null}
      {form === "task" && project ? (
        <TaskFormDialog
          projectId={project.id}
          finalFocus={opener}
          onClose={closeForm}
          onSaved={(task) => {
            closeForm()
            if (!announceHidden.task(task)) void navigate(paths.task(task.id))
          }}
        />
      ) : null}
    </>
  )
}

/** Шапка: назва, статус, відповідальний, строк і поля розширення. */
function useProjectHeader(
  project: Project | undefined,
  slotActions: KeyedChanges<ObjectPageAction, ProjectActionId> | undefined,
  lock: EditLock,
  onEdit: (opener: HTMLElement) => void,
): ObjectPageHeader | undefined {
  const t = useTasksT()
  const { extension } = useTasksModule()
  const statuses = useProjectStatuses()
  const extensionFields = useExtensionFields(extension.projects?.fields)
  const { responsible } = useRecordFields()
  if (!project) return undefined
  const fields: (RecordField & { id: ProjectFieldId })[] = [
    responsible.headerField(project),
    {
      id: "dueDate",
      label: t("project.fields.dueDate"),
      value: <DueDate dueDate={project.dueDate} />,
    },
  ]
  const actions: (ObjectPageAction & { id: ProjectActionId })[] = [
    {
      id: "edit",
      node: (
        <AccessButton
          resource={PROJECTS}
          action="update"
          icon="edit"
          label={t("project.edit")}
          deniedReason={t("project.editDenied")}
          record={project}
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
          resource={PROJECTS}
          record={project}
          name={projectName(project)}
          variant="button"
        />
      ),
    },
    {
      id: "delete",
      node: (
        <TasksDeleteAction
          entity="project"
          record={project}
          lockReason={lock.reason}
        />
      ),
    },
  ]
  return {
    title: project.name,
    status: (
      <StatusBadge
        status={statuses.byId.get(project.status) ?? project.status}
      />
    ),
    fields: applyKeyedChanges(
      fields,
      mapKeyedChanges(extension.projects?.recordFields, (field) =>
        extensionFields.displayEntry(field, project),
      ),
    ),
    actions: applyKeyedChanges(actions, slotActions),
  }
}
