/**
 * Тип розширення модуля I1 — публічний API модуля (ADR-0020, ADR-0025): несумісна зміна — мажорна
 * версія кіта й розділ «Як оновити розширення» в CHANGELOG.
 *
 * Розширення лежить у файлі проекту `src/extensions/I1-tasks.ts(x)` і передається у фабрику
 * `createTasksModule({ extension })`; моки беруть лише дані без компонентів (`fields`, `statuses`) —
 * `createTasksMocks({ extension })`. Ключі модуля в `hide`, `move` і `place` — типи нижче: модуль
 * перейменує ключ — TypeScript покаже місце у файлі розширення.
 */
import type {
  ExtensionColumn,
  ExtensionColumnChange,
  ExtensionField,
  ExtensionFilter,
  ExtensionTab,
} from "@/lib/extension-fields"
import type { ExtensionFormChanges } from "@/lib/extension-form"
import type { Keyed, KeyedChanges } from "@/lib/extensions"
import type { ModuleStrings } from "@/lib/i18n-namespaces"
import type { ExtensionStatusChanges } from "@/lib/statuses"
import type {
  ExtensionAction,
  ExtensionAside,
  ExtensionSection,
} from "@/components/templates/object-page"

import type { Project, ProjectStatus, Task, TaskStatus } from "./contract"
import type ukMessages from "./i18n/uk.json"

export type TaskColumnId =
  "pin" | "title" | "status" | "projectId" | "responsibleId" | "dueDate"
export type TaskFilterId = "projectId" | "responsibleId" | "milestone"
/** Вкладки списку задач: «Відкриті», «Мої», «Особисті» (без проекту), «Усі». */
export type TaskTabId = "open" | "mine" | "personal" | "all"
/** Ключові поля шапки картки задачі; «Повтор» і «Наступна задача» — лише в задачі з повтором (ADR-0115). */
export type TaskFieldId =
  "projectId" | "responsibleId" | "dueDate" | "recurrence" | "nextTaskId"
/** Секції картки задачі. */
export type TaskSectionId = "description"
export type TaskActionId = "edit" | "pin" | "delete"
/** Поля форми задачі (ключ — ім'я поля запису). */
export type TaskFormFieldId =
  | "title"
  | "projectId"
  | "milestone"
  | "status"
  | "dueDate"
  | "recurrence"
  | "description"
  | "responsibleId"

export type ProjectColumnId =
  "pin" | "name" | "status" | "responsibleId" | "dueDate"
export type ProjectFilterId = "responsibleId"
/** Вкладки списку проектів: «Усі» і статуси; статус розширення — теж вкладка з його ключем. */
export type ProjectTabId = "all" | ProjectStatus | (string & {})
export type ProjectFieldId = "responsibleId" | "dueDate"
/** Секції картки проекту: «Віхи» (ADR-0115), «Задачі», «Опис». */
export type ProjectSectionId = "milestones" | "tasks" | "description"
export type ProjectActionId = "edit" | "pin" | "delete"
export type ProjectFormFieldId =
  "name" | "status" | "dueDate" | "description" | "responsibleId"

/** Ключі списку сутності. */
interface ListKeys {
  column: string
  filter: string
  tab: string
}

/** Ключі картки й форми сутності. */
interface CardKeys {
  field: string
  section: string
  action: string
  formField: string
}

/** Зміни списку: нові поля, колонки, фільтри панелі й вкладки. */
export interface TasksListChanges<K extends ListKeys> {
  /** Нові поля запису: схема, підписи, значення для моків (`lib/extension-fields`). */
  readonly fields?: readonly ExtensionField[]
  /** Колонки таблиці; нова — з поля розширення, `change` — назва, ширина чи пріоритет колонки модуля. */
  readonly columns?: KeyedChanges<
    ExtensionColumn,
    K["column"],
    ExtensionColumnChange
  >
  /** Фільтри панелі; новий — з поля розширення (список, так/ні, дата). */
  readonly filters?: KeyedChanges<ExtensionFilter, K["filter"]>
  /** Вкладки списку з фільтром даними. */
  readonly tabs?: KeyedChanges<ExtensionTab, K["tab"]>
}

/** Зміни картки й форми: шапка, секції, дії, стрічка, журнал, блокування. */
export interface TasksCardChanges<T, K extends CardKeys> {
  /** Ключові поля шапки; нове — з поля розширення. */
  readonly recordFields?: KeyedChanges<Keyed, K["field"]>
  /** Секції картки — компоненти проекту в слотах. */
  readonly sections?: KeyedChanges<ExtensionSection<T>, K["section"]>
  /** Дії в шапці — компоненти проекту з правом `access`. */
  readonly actions?: KeyedChanges<ExtensionAction<T>, K["action"]>
  /**
   * Стрічка картки замість «Історії»: `timelineModule.aside` модуля N1 чи свій компонент (ADR-0054).
   * Без неї картка не робить запитів стрічки.
   */
  readonly aside?: ExtensionAside<T>
  /** `false` — картка без журналу «Історія»: бекенд не веде журналу змін. */
  readonly history?: boolean
  /** `false` — картка без «Редагує …» (ADR-0051). */
  readonly editLock?: boolean
  /**
   * Форма створення й зміни (`lib/extension-form`): `add` — поле розширення з `fields`, `hide` і
   * `move` — поля модуля, `change` — підпис і підказка поля модуля.
   */
  readonly form?: ExtensionFormChanges<K["formField"]>
}

export interface TaskIds {
  column: TaskColumnId
  filter: TaskFilterId
  tab: TaskTabId
  field: TaskFieldId
  section: TaskSectionId
  action: TaskActionId
  formField: TaskFormFieldId
}

export interface ProjectIds {
  column: ProjectColumnId
  filter: ProjectFilterId
  tab: ProjectTabId
  field: ProjectFieldId
  section: ProjectSectionId
  action: ProjectActionId
  formField: ProjectFormFieldId
}

export interface TaskListExtension
  extends TasksListChanges<TaskIds>, TasksCardChanges<Task, TaskIds> {
  /**
   * Етапи задачі (колонки дошки): додати, сховати з вибору; `change` — підпис, тон чи іконка етапу
   * модуля без заміни. Колонка «Скасовано» згорнута, поки людина не вибрала свого.
   */
  readonly statuses?: ExtensionStatusChanges<TaskStatus>
}

export interface ProjectListExtension
  extends TasksListChanges<ProjectIds>, TasksCardChanges<Project, ProjectIds> {
  /** Статуси проекту; новий статус стає й вкладкою списку. */
  readonly statuses?: ExtensionStatusChanges<ProjectStatus>
}

/** Рядки модуля (простір імен `I1-tasks`, `i18n/uk.json`). */
export type TasksMessages = typeof ukMessages

export interface TasksExtension {
  readonly tasks?: TaskListExtension
  readonly projects?: ProjectListExtension
  /** Перевизначення рядків модуля за ключами `i18n/*.json`, кожною мовою окремо. */
  readonly strings?: ModuleStrings<TasksMessages>
}

/** Те, що беруть моки: дані без компонентів. */
export interface TasksMockExtension {
  readonly tasks?: Pick<TaskListExtension, "fields" | "statuses">
  readonly projects?: Pick<ProjectListExtension, "fields" | "statuses">
}
