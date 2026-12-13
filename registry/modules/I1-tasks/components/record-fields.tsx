import { useMemo } from "react"

import { useExtensionFields } from "@/lib/extension-fields"

import {
  PROJECT_ID,
  projectExtensionField,
  RESPONSIBLE_ID,
  responsibleExtensionField,
} from "../contract"
import { useTasksT } from "../use-tasks-t"

/**
 * Поля-записи модуля — «Відповідальний» (довідник `users`, ADR-0039) і «Проект» задачі (ресурс
 * `projects`): колонка списку, фільтр панелі й поле шапки картки з підписом із сервера, як у
 * поля-запису розширення (ADR-0030). Ключ поля один усюди — ним його ховає розширення (`hide`).
 */
export function useRecordFields() {
  const t = useTasksT()
  const fields = useMemo(
    () => [
      responsibleExtensionField(t("responsible.label")),
      projectExtensionField(t("tasks.columns.projectId")),
    ],
    [t],
  )
  const api = useExtensionFields(fields)
  return useMemo(() => {
    const parts = <K extends string>(id: K, minWidth: number) => ({
      column: { ...api.column({ id, minWidth, priority: 5 }), id },
      filter: { ...api.filter({ id }), id },
      headerField: (record: unknown) => ({
        ...api.displayEntry({ id }, record),
        id,
      }),
    })
    return {
      responsible: parts(RESPONSIBLE_ID, 12),
      project: parts(PROJECT_ID, 12),
    }
  }, [api])
}
