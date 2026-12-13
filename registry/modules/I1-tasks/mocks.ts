/**
 * Моки модуля I1 на MSW (ADR-0002, ADR-0003): проекти й задачі з закріпленням, «своїми» записами на
 * правах `:own` (ADR-0039) і особистими задачами без проекту (ADR-0114): чужу особисту задачу сервер
 * не показує нікому, і з правом на всі записи. Сценарії `success`, `error`, `empty`, `slow`,
 * `conflict`, `forbidden`, `offline` — для кожного ресурсу окремо (`lib/mock-scenarios`, панель
 * розробника), права — `<ресурс>:<дія>` поточного користувача моків.
 *
 *   const tasks = createTasksMocks({ extension: tasksMockExtension, trash: { bin: trash.bin } })
 *   setupWorker(...platform, ...tasks.handlers)
 *
 * Поля й етапи розширення проекту (`TasksMockExtension`) — у схемі й у фікстурах. Перевірки сервера:
 * проект задачі — проект компанії запиту (422 `projectId: invalid`), особиста задача — з
 * відповідальним (422 `responsibleId: required`). З опцією `trash` (`createTrashMocks` з
 * lib/mock-trash, ADR-0095) видалена задача чи проект іде в кошик; задачі видаленого проекту лишаються.
 */
import {
  extensionAuditOptions,
  withMockValues,
  type ExtensionField,
} from "@/lib/extension-fields"
import { mockResponsibleErrors } from "@/lib/mock-responsible"
import type { MockDeniedRule } from "@/lib/mock-scope"
import type { MockTrashBin, MockTrashSeed } from "@/lib/mock-trash"
import {
  createResourceHandlers,
  mockRecordTitle,
  type MockWrite,
} from "@/lib/mocks"
import { withStatusSamples } from "@/lib/statuses-core"

import {
  isPersonalTask,
  PROJECT_ID,
  PROJECTS,
  projectExtensionField,
  projectSchemaFor,
  RESPONSIBLE_ID,
  responsibleExtensionField,
  TASKS,
  TASKS_RESOURCES,
  taskSchemaFor,
  type Project,
  type Task,
} from "./contract"
import type { TasksMockExtension } from "./extension"
import {
  createTasksFixtures,
  type TasksFixtureOptions,
  type TasksFixtures,
} from "./fixtures"

export interface TasksMocksOptions extends TasksFixtureOptions {
  /** Поля й етапи розширення проекту — дані без компонентів. */
  readonly extension?: TasksMockExtension
  /** Початок адрес API, як у `createResourceHandlers` (за замовчуванням `/api/v1`). */
  readonly baseUrl?: string
  /** Свої заборони проекту на записі (`deniedActions`, ADR-0037): код зі своєю причиною. */
  readonly deniedActions?: {
    readonly projects?: MockDeniedRule<Project>
    readonly tasks?: MockDeniedRule<Task>
  }
  /**
   * Кошик застосунку (`createTrashMocks(...).bin`): видалена задача чи проект — у кошик; `deleted` —
   * записи засіву, що лежать у кошику з першого запиту (демо).
   */
  readonly trash?: {
    readonly bin: MockTrashBin
    readonly deleted?: {
      readonly projects?: readonly MockTrashSeed[]
      readonly tasks?: readonly MockTrashSeed[]
    }
  }
}

/** Підписи полів-записів у журналі змін; сам показ — назвою запису, а не `id`. */
const AUDIT_RECORD_FIELDS = [
  responsibleExtensionField({ uk: "Відповідальний", en: "Responsible" }),
  projectExtensionField({ uk: "Проект", en: "Project" }),
]

const labelOf = (name: string) =>
  TASKS_RESOURCES.find((resource) => resource.name === name)?.label

const COMMON_LABELS = {
  status: { uk: "Статус", en: "Status" },
  dueDate: { uk: "Строк", en: "Due date" },
  description: { uk: "Опис", en: "Description" },
} as const

export function createTasksMocks({
  extension,
  baseUrl,
  deniedActions,
  trash,
  ...fixtureOptions
}: TasksMocksOptions = {}) {
  // Свіжі фікстури на кожне скидання моків: записи змінюються на місці (PATCH, закріплення).
  const fixtures = (): TasksFixtures => createTasksFixtures(fixtureOptions)
  const locale = fixtureOptions.locale ?? "uk"
  // Поля розширення в журналі — підписом, значенням зі списку й назвою запису довідника, а не ключем.
  const auditOf = (fields: readonly ExtensionField[] = []) =>
    extensionAuditOptions(
      locale,
      [...AUDIT_RECORD_FIELDS, ...fields],
      mockRecordTitle,
    )
  const projectAudit = auditOf(extension?.projects?.fields)
  const taskAudit = auditOf(extension?.tasks?.fields)

  const projects = createResourceHandlers({
    resource: PROJECTS,
    baseUrl,
    schema: projectSchemaFor(extension?.projects),
    data: () =>
      withMockValues(
        withStatusSamples(fixtures().projects, extension?.projects?.statuses),
        extension?.projects?.fields,
      ),
    searchFields: ["name"],
    label: labelOf(PROJECTS),
    fieldLabels: {
      ...projectAudit.fieldLabels,
      ...COMMON_LABELS,
      name: { uk: "Назва", en: "Name" },
    },
    auditValue: projectAudit.auditValue,
    pins: true,
    responsibleField: RESPONSIBLE_ID,
    deniedActions: deniedActions?.projects,
    ...(trash
      ? { trash: { bin: trash.bin, deleted: trash.deleted?.projects } }
      : {}),
  })

  /** Проект задачі — проект компанії запиту: перевіряємо лише нове значення, а не старе. */
  const projectErrors = (
    next: Readonly<Record<string, unknown>>,
    write: MockWrite<Task>,
  ) => {
    const projectId = next[PROJECT_ID]
    if (typeof projectId !== "string") return undefined
    if (write.previous?.projectId === projectId) return undefined
    const [project] = projects.db.select({ id: projectId }, write.companyId)
    return project ? undefined : { [PROJECT_ID]: "invalid" }
  }

  /**
   * Особиста задача без відповідального нікому не видна: сервер такої не приймає. Задача, що стає
   * особистою, перевіряє відповідального, як при передачі, і тоді, коли поле не змінилось: людина, що
   * пішла з компанії чи втратила право, задачу не побачить.
   */
  const personalErrors = (
    next: Readonly<Record<string, unknown>>,
    write: MockWrite<Task>,
  ) => {
    if (next[PROJECT_ID] != null) return undefined
    if (!next[RESPONSIBLE_ID]) return { [RESPONSIBLE_ID]: "required" }
    const becomesPersonal = write.previous && write.previous.projectId != null
    if (!becomesPersonal) return undefined
    return (
      mockResponsibleErrors({
        field: RESPONSIBLE_ID,
        resource: TASKS,
        // Компанія запису, як у перевірці передачі кіта: спільний запис — `null`.
        companyId: typeof next.companyId === "string" ? next.companyId : null,
        value: next[RESPONSIBLE_ID],
        previous: undefined,
      }) ?? undefined
    )
  }

  const tasks = createResourceHandlers({
    resource: TASKS,
    baseUrl,
    schema: taskSchemaFor(extension?.tasks),
    data: () =>
      withMockValues(
        withStatusSamples(fixtures().tasks, extension?.tasks?.statuses),
        extension?.tasks?.fields,
      ),
    searchFields: ["title"],
    label: labelOf(TASKS),
    fieldLabels: {
      ...taskAudit.fieldLabels,
      ...COMMON_LABELS,
      status: { uk: "Етап", en: "Stage" },
      title: { uk: "Назва", en: "Title" },
    },
    auditValue: taskAudit.auditValue,
    pins: true,
    responsibleField: RESPONSIBLE_ID,
    personal: isPersonalTask,
    deniedActions: deniedActions?.tasks,
    validateWrite: (next, write) =>
      projectErrors(next, write) ?? personalErrors(next, write),
    ...(trash
      ? { trash: { bin: trash.bin, deleted: trash.deleted?.tasks } }
      : {}),
  })

  return {
    handlers: [...tasks.handlers, ...projects.handlers],
    db: { projects: projects.db, tasks: tasks.db },
  }
}
