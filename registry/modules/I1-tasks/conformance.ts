/**
 * Проекти й задачі модуля I1 для перевірки бекенду (`tools/conformance`, ADR-0126). Задача — завжди в проекті:
 * особисту (ADR-0114) бачить лише відповідальний, тож правила «колега бачить, але не змінює» до неї не
 * застосовні. Повтору задач (ADR-0115) набір поки не перевіряє.
 */
import {
  PROJECT_ID,
  PROJECTS,
  projectSchemaFor,
  RESPONSIBLE_ID,
  TASKS,
  taskSchemaFor,
} from "./contract"

/** Створити запис іншого ресурсу за його описом: дає набір перевірки. */
interface RelatedRecords<Probe> {
  readonly created: (
    probe: Probe,
    text: string,
  ) => Promise<{ readonly id: string }>
}

const shared = {
  nullableField: { name: "dueDate", value: "2027-03-10" },
  responsibleField: RESPONSIBLE_ID,
  pins: true,
}

export const projectProbe = {
  ...shared,
  resource: PROJECTS,
  schema: projectSchemaFor(),
  textField: "name",
  create: (name: string) => ({
    name,
    status: "on_hold",
    description: "Проект з перевірки",
    dueDate: "2027-02-01",
  }),
}

/** Задача проекту за його описом: у розширеного — свій, з обов'язковими полями. */
export const taskProbeFor = <Projects>(projects: Projects) => ({
  ...shared,
  resource: TASKS,
  schema: taskSchemaFor(),
  textField: "title",
  links: { [PROJECT_ID]: projects },
  create: (title: string) => ({
    title,
    status: "in_progress",
    description: "Задача з перевірки",
    dueDate: "2027-02-01",
    milestone: true,
  }),
  prepare: async (records: RelatedRecords<Projects>, title: string) => ({
    [PROJECT_ID]: (await records.created(projects, title)).id,
  }),
})

export const taskProbe = taskProbeFor(projectProbe)

export const tasksConformance = [projectProbe, taskProbe]
