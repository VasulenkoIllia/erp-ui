import { DocumentDeleteAction } from "@/components/erp/document-delete-action"

import { PROJECTS, TASKS, type Project, type Task } from "../contract"
import { useTasksModule } from "../module-context"
import { useTasksT } from "../use-tasks-t"

type Deletable =
  { entity: "task"; record: Task } | { entity: "project"; record: Project }

/**
 * «Видалити» в шапці картки задачі чи проекту (ADR-0095): кнопка кіта зі словами модуля, право
 * `<ресурс>:delete` («Свої» — свій запис). З кошиком на сервері — без підтвердження, зі «Скасувати»;
 * без нього — підтвердження: видалення назавжди. Задачі видаленого проекту лишаються.
 */
export function TasksDeleteAction({
  lockReason,
  ...target
}: Deletable & {
  /** Запис редагує інша людина (`useEditLock`). */
  lockReason: string | undefined
}) {
  const t = useTasksT()
  const { paths } = useTasksModule()
  const prefix = target.entity
  return (
    <DocumentDeleteAction
      resource={target.entity === "task" ? TASKS : PROJECTS}
      document={target.record}
      name={target.entity === "task" ? target.record.title : target.record.name}
      listPath={target.entity === "task" ? paths.tasks : paths.projects}
      lockReason={lockReason}
      texts={{
        button: t(`${prefix}.delete.button`),
        denied: t(`${prefix}.delete.denied`),
        done: t(`${prefix}.delete.done`),
        trashed: t(`${prefix}.delete.trashed`),
        title: t(`${prefix}.delete.title`),
        description: t(`${prefix}.delete.description`),
        confirm: t(`${prefix}.delete.confirm`),
      }}
    />
  )
}
