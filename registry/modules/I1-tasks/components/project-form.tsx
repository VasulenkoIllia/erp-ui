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
  DEFAULT_PROJECT_STATUS,
  PROJECTS,
  projectSchemaFor,
  type Project,
} from "../contract"
import type { ProjectFormFieldId } from "../extension"
import { useTasksModule } from "../module-context"
import { useTasksT } from "../use-tasks-t"
import {
  changedFields,
  useCommonItems,
  useCommonSchemas,
  useRecordFormFields,
  type CommonFormValues,
} from "./form-parts"
import { useProjectStatuses } from "./statuses"

/**
 * Форма проекту в діалозі (ADR-0026): створення зі списку, зміна з картки. Поля модуля — назва,
 * статус, строк, опис, відповідальний; поля розширення — з `form` розширення проекту.
 */

type ProjectFormValues = CommonFormValues & { name: string }

const MODULE_FIELDS = [
  "name",
  "status",
  "dueDate",
  "description",
] as const satisfies readonly ProjectFormFieldId[]

const LOCKED_FIELDS: readonly ProjectFormFieldId[] = ["name"]

function useProjectFormValues(ext: ExtensionFormApi<ProjectFormFieldId>) {
  const toValues = useCallback(
    (project: Project): ProjectFormValues => ({
      name: project.name,
      status: project.status,
      dueDate: project.dueDate ?? "",
      description: project.description,
      ...ext.values(project),
    }),
    [ext],
  )
  const emptyValues = (): ProjectFormValues => ({
    name: "",
    status: DEFAULT_PROJECT_STATUS,
    dueDate: "",
    description: "",
    ...ext.values(),
  })
  return { toValues, emptyValues }
}

export interface ProjectFormDialogProps {
  /** Проект для зміни; без нього — створення. */
  readonly project?: Project
  readonly onClose: () => void
  readonly onSaved: (project: Project) => void
  readonly finalFocus?: RefObject<HTMLElement | null>
}

/** Діалог змонтований, лише поки відкритий: `{editing ? <ProjectFormDialog … /> : null}`. */
export function ProjectFormDialog({
  project,
  onClose,
  onSaved,
  finalFocus,
}: ProjectFormDialogProps) {
  const t = useTasksT()
  const kitT = useErpUiT(ukRecords)
  const { extension } = useTasksModule()
  const statuses = useProjectStatuses()
  const recordFields = useRecordFormFields(
    extension.projects?.fields,
    extension.projects?.form,
    { resource: PROJECTS, isNew: !project, responsibleAfter: "description" },
  )
  const ext = useExtensionForm(recordFields.fields, recordFields.changes)
  const common = useCommonSchemas()
  const schema = useMemo(
    () =>
      z.object({
        name: common.title,
        status: common.status,
        dueDate: common.dueDate,
        description: common.description,
        ...ext.shape,
      }),
    [common, ext.shape],
  )
  const recordSchema = useMemo(
    () => projectSchemaFor(extension.projects),
    [extension.projects],
  )
  const { toValues, emptyValues } = useProjectFormValues(ext)
  const state = useRecordForm<ProjectFormValues, Project>({
    resource: PROJECTS,
    record: project,
    schema,
    defaultValues: project ? toValues(project) : emptyValues(),
    recordSchema,
    toPayload: (values, keys) => ({
      ...changedFields(values, MODULE_FIELDS, keys),
      ...ext.payload(values, keys),
    }),
    toValues,
    onSaved: (saved) => {
      toast.success(
        t(project ? "project.form.saved" : "project.form.created", {
          name: saved.name,
        }),
      )
      onSaved(saved)
    },
    onUnchanged: onClose,
  })
  const fieldItems = useCommonItems(state.form.control, statuses, {
    name: "name",
    labels: {
      title: t("project.form.fields.name"),
      status: t("project.form.fields.status"),
      dueDate: t("project.form.fields.dueDate"),
      description: t("project.form.fields.description"),
    },
  })
  const moduleItems: (RecordFormItem & { id: ProjectFormFieldId })[] = [
    { ...fieldItems.title, id: "name" },
    { ...fieldItems.status, id: "status" },
    { ...fieldItems.dueDate, id: "dueDate" },
    { ...fieldItems.description, id: "description" },
  ]
  return (
    <RecordFormDialog
      onClose={onClose}
      title={t(project ? "project.form.editTitle" : "project.form.createTitle")}
      description={project?.name}
      submitLabel={kitT(project ? "recordForm.save" : "recordForm.create")}
      state={state}
      items={applyKeyedChanges(moduleItems, ext.items(state.form.control), {
        locked: LOCKED_FIELDS,
      })}
      finalFocus={finalFocus}
    />
  )
}
