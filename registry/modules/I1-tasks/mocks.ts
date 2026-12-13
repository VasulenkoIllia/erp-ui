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
 *
 * Повтор (ADR-0115): задача з повтором потребує строку (422 `dueDate: required`), правило — з підмножини кіта
 * (422 `recurrence: invalid`); перевірка — лише коли запит змінює повтор чи строк. Закриття такої задачі створює наступну (сьогодні — день компанії запиту) і пише
 * її `id` у `nextTaskId` закритої окремою зміною з журналом; відповідь `PATCH` уже має це поле.
 */
import {
  extensionAuditOptions,
  withMockValues,
  type ExtensionField,
} from "@/lib/extension-fields"
import { mockCompanyToday } from "@/lib/mock-company"
import { mockResponsibleErrors } from "@/lib/mock-responsible"
import type { MockDeniedRule } from "@/lib/mock-scope"
import type { MockTrashBin, MockTrashSeed } from "@/lib/mock-trash"
import type { Recurrence } from "@/lib/recurrence"
import {
  createResourceHandlers,
  mockRecordTitle,
  type MockWrite,
} from "@/lib/mocks"
import { withStatusSamples } from "@/lib/statuses-core"

import {
  isPersonalTask,
  MILESTONE,
  NEXT_TASK_ID,
  PROJECT_ID,
  PROJECTS,
  projectExtensionField,
  projectSchemaFor,
  RECURRENCE,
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
  closesRecurringTask,
  nextTaskDueDate,
  nextTaskOf,
  taskRecurrenceErrors,
} from "./next-task-rules"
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

/** Наступна задача повтору в журналі закритої — назвою задачі (ADR-0115). */
const NEXT_TASK_AUDIT_FIELD = {
  id: NEXT_TASK_ID,
  type: "record",
  label: { uk: "Наступна задача", en: "Next task" },
  resource: TASKS,
  labelField: "title",
} as const satisfies ExtensionField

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
  const taskAudit = auditOf([
    NEXT_TASK_AUDIT_FIELD,
    ...(extension?.tasks?.fields ?? []),
  ])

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

  const taskFieldIds = (extension?.tasks?.fields ?? []).map(({ id }) => id)

  /**
   * Закриття задачі з повтором (ADR-0115): наступна — копія з новим строком, її `id` — у закриту. Розклад
   * закінчився чи правило поза підмножиною кіта — наступної немає. Створює сервер, а не той, хто закрив:
   * відповідальний — як у закритої, і порожній теж. Відмова схеми на копії валідної задачі — помилка моку, а не
   * мовчазний пропуск: повтор не повинен зникати непомітно.
   */
  const createNextTask = (next: Task | undefined, write: MockWrite<Task>) => {
    if (!next?.recurrence || !closesRecurringTask(next, write.previous)) return
    const dueDate = nextTaskDueDate(
      next.recurrence,
      next.dueDate,
      mockCompanyToday(write.companyId),
    )
    if (!dueDate) return
    // Спільна задача (без компанії) лишає спільною й наступну, а не переносить у компанію того, хто закрив.
    const created = tasks.db.insert(
      nextTaskOf(next, dueDate, taskFieldIds),
      next.companyId ?? null,
      write.user,
      { asServer: true },
    )
    if (!("record" in created))
      throw new Error(
        `I1 mocks: next task of ${next.id} refused: ${JSON.stringify(created.fieldErrors)}`,
      )
    const linked = tasks.db.patch(next.id, {
      [NEXT_TASK_ID]: created.record.id,
    })
    if (!linked || !("record" in linked))
      throw new Error(`I1 mocks: next task id not written to ${next.id}`)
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
      [MILESTONE]: { uk: "Віха", en: "Milestone" },
      [RECURRENCE]: { uk: "Повтор", en: "Repeat" },
    },
    auditValue: {
      ...taskAudit.auditValue,
      // Повтор у журналі — правилом RRULE: текст людською мовою дає клієнт (`RecurrenceSummary`).
      [RECURRENCE]: (value: Recurrence) => value.rule,
    },
    pins: true,
    responsibleField: RESPONSIBLE_ID,
    personal: isPersonalTask,
    deniedActions: deniedActions?.tasks,
    serverFields: [NEXT_TASK_ID],
    validateWrite: (next, write) =>
      projectErrors(next, write) ??
      personalErrors(next, write) ??
      taskRecurrenceErrors(next, write.previous),
    afterWrite: createNextTask,
    ...(trash
      ? { trash: { bin: trash.bin, deleted: trash.deleted?.tasks } }
      : {}),
  })

  return {
    handlers: [...tasks.handlers, ...projects.handlers],
    db: { projects: projects.db, tasks: tasks.db },
  }
}
