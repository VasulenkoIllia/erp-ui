/**
 * Демо-дані модуля I1 українською й англійською (SPEC §17) — вони ж шаблон даних для першого запуску
 * (PF12). Строки — відносно «сьогодні» засіву: є прострочені, на сьогодні, наступні й без строку.
 * Назви — дані, а не рядки інтерфейсу: мова даних (`locale`) окремо від мови інтерфейсу (SPEC §11).
 * Віхи й повтори (ADR-0115): три віхи в проектах, щотижнева задача проекту й щомісячна особиста задача.
 */
import { addDays, todayIn, type CalendarDate } from "@/lib/dates"
import {
  formatRecurrenceRule,
  recurrenceWeekday,
  type Recurrence,
  type RecurrenceRule,
} from "@/lib/recurrence"

import {
  PROJECT_STATUSES,
  PROJECTS,
  TASK_STATUSES,
  TASKS,
  type Project,
  type Task,
} from "./contract"

export type FixtureLocale = "uk" | "en"

export interface TasksFixtureOptions {
  readonly locale?: FixtureLocale
  /** Компанія користувача (тенант) проекту № i й особистої задачі № i; за замовчуванням — спільний (`null`). */
  readonly companyOf?: (index: number) => string | null
  /**
   * Відповідальний запису № i (`id` людини компанії запису); за замовчуванням — нікого (`null`). Особиста
   * задача без відповідального нікому не видна, тож засів її пропускає.
   */
  readonly responsibleOf?: (
    index: number,
    companyId: string | null,
    resource: typeof PROJECTS | typeof TASKS,
  ) => string | null
  /** «Сьогодні» засіву: від нього строки; за замовчуванням — день людини. */
  readonly today?: CalendarDate
}

export interface TasksFixtures {
  readonly projects: Project[]
  readonly tasks: Task[]
}

const PROJECT_NAMES: Record<FixtureLocale, readonly string[]> = {
  uk: [
    "Сайт для пекарні «Колосок»",
    "Мобільний застосунок доставки",
    "Перехід на нову CRM",
    "Ребрендинг кав'ярні «Зерно»",
    "Річний звіт 2026",
    "Внутрішній портал",
  ],
  en: [
    "Website for Kolosok bakery",
    "Delivery mobile app",
    "Moving to the new CRM",
    "Zerno coffee shop rebrand",
    "Annual report 2026",
    "Internal portal",
  ],
}

/** Статус проекту № i: більшість активні, один призупинений, один завершений. */
const PROJECT_STATUS_OF = [0, 0, 0, 1, 2, 0] as const

/** Задачі будь-якого проекту по черзі: назва й опис мовою даних. */
const TASK_TITLES: Record<FixtureLocale, readonly string[]> = {
  uk: [
    "Узгодити обсяг робіт",
    "Підготувати кошторис",
    "Зібрати вимоги від замовника",
    "Намалювати макети головних екранів",
    "Налаштувати тестовий сервер",
    "Написати текст для сторінки «Про нас»",
    "Перевірити доступність форм",
    "Підготувати демо для замовника",
    "Виправити зауваження після демо",
    "Передати доступи замовнику",
  ],
  en: [
    "Agree on the scope of work",
    "Prepare the estimate",
    "Collect requirements from the client",
    "Draw mockups of the main screens",
    "Set up the test server",
    "Write copy for the About page",
    "Check form accessibility",
    "Prepare a demo for the client",
    "Fix remarks after the demo",
    "Hand over access to the client",
  ],
}

const TASK_DESCRIPTIONS: Record<FixtureLocale, readonly string[]> = {
  uk: [
    "Зустріч із замовником: перелік сторінок, строки й хто погоджує.",
    "",
    "Опитувальник надіслано, чекаємо відповідей до кінця тижня.",
    "",
  ],
  en: [
    "Meeting with the client: list of pages, deadlines and who approves.",
    "",
    "The questionnaire is sent, waiting for answers by the end of the week.",
    "",
  ],
}

/** Особисті задачі (без проекту, ADR-0114): робочі дрібниці людини. */
const PERSONAL_TITLES: Record<FixtureLocale, readonly string[]> = {
  uk: [
    "Оновити підпис у пошті",
    "Прочитати регламент відпусток",
    "Записати ідеї для презентації",
    "Пройти курс з безпеки даних",
    "Розібрати вхідні листи",
    "Підготувати питання до наради",
  ],
  en: [
    "Update the email signature",
    "Read the vacation policy",
    "Write down ideas for the presentation",
    "Take the data security course",
    "Sort out the inbox",
    "Prepare questions for the meeting",
  ],
}

/** Задач на проект: перший — найбільший, решта менші. */
const TASKS_PER_PROJECT = [8, 6, 5, 4, 3, 2] as const
/** Строки задач по черзі, днів від «сьогодні»; `null` — без строку. */
const DUE_OFFSETS = [-6, -2, 0, 1, 3, 7, null, 14, -1, 21] as const
/** Етапи задач по черзі: здебільшого в роботі, частина готова, одна скасована. */
const STATUS_ORDER = [0, 1, 0, 2, 1, 0, 3, 2, 1, 0] as const

const dueOf = (today: CalendarDate, index: number) => {
  const offset = DUE_OFFSETS[index % DUE_OFFSETS.length] ?? null
  return offset === null ? null : addDays(today, offset)
}

const pick = <T>(items: readonly T[], index: number): T =>
  items[index % items.length]

/** Пояс правил повтору засіву: строк задачі — день без часу, тож пояс розкладу не зсуває. */
const FIXTURE_TIME_ZONE = "Europe/Kyiv"

/** Віхи проектів (ADR-0115): задача № i з назвою ключової дати. */
const MILESTONE_TITLES: Readonly<
  Record<number, Readonly<Record<FixtureLocale, string>>>
> = {
  5: { uk: "Запуск сайту", en: "Website launch" },
  9: { uk: "Реліз застосунку в магазинах", en: "App store release" },
  19: { uk: "Презентація нового бренду", en: "New brand presentation" },
}

/** Задача проекту № i, що повторюється щотижня з дня строку; серія почалась два тижні тому. */
const WEEKLY_TASK = 2
const WEEKLY_TITLE: Readonly<Record<FixtureLocale, string>> = {
  uk: "Щотижневий звіт замовнику",
  en: "Weekly client report",
}
/** Особиста задача № i, що повторюється щомісяця в число строку. */
const MONTHLY_PERSONAL_TASK = 4

const recurrenceOf = (
  rule: RecurrenceRule,
  start: CalendarDate,
): Recurrence => {
  const context = { start, timeZone: FIXTURE_TIME_ZONE }
  return { ...context, rule: formatRecurrenceRule(rule, context) }
}

/** Щотижня в день тижня строку, перший строк — два тижні тому. */
const weeklyFrom = (dueDate: CalendarDate) =>
  recurrenceOf(
    {
      frequency: "weekly",
      interval: 1,
      weekdays: [recurrenceWeekday(dueDate)],
    },
    addDays(dueDate, -14),
  )

/** Щомісяця в число строку, перший строк — сам строк. */
const monthlyFrom = (dueDate: CalendarDate) =>
  recurrenceOf(
    {
      frequency: "monthly",
      interval: 1,
      monthDay: Number(dueDate.slice(8, 10)),
    },
    dueDate,
  )

/** Віха чи повтор задачі проекту № i: назва й поля замість звичайних. */
function projectTaskExtras(
  index: number,
  locale: FixtureLocale,
  dueDate: CalendarDate | null,
): Partial<Task> {
  const milestone = MILESTONE_TITLES[index]
  if (milestone) return { title: milestone[locale], milestone: true }
  if (index === WEEKLY_TASK && dueDate)
    return { title: WEEKLY_TITLE[locale], recurrence: weeklyFrom(dueDate) }
  return {}
}

export function createTasksFixtures({
  locale = "uk",
  companyOf = () => null,
  responsibleOf = () => null,
  today = todayIn(),
}: TasksFixtureOptions = {}): TasksFixtures {
  const projects: Project[] = PROJECT_NAMES[locale].map((name, index) => {
    const companyId = companyOf(index)
    return {
      id: `prj-${String(index + 1).padStart(3, "0")}`,
      version: 1,
      companyId,
      name,
      description: "",
      status: PROJECT_STATUSES[pick(PROJECT_STATUS_OF, index)],
      responsibleId: responsibleOf(index, companyId, PROJECTS),
      dueDate: index === 4 ? null : addDays(today, 10 + index * 9),
    }
  })
  const tasks: Task[] = []
  projects.forEach((project, projectIndex) => {
    const count = pick(TASKS_PER_PROJECT, projectIndex)
    for (let step = 0; step < count; step += 1) {
      const index = tasks.length
      const dueDate = dueOf(today, index)
      tasks.push({
        id: `tsk-${String(index + 1).padStart(3, "0")}`,
        version: 1,
        companyId: project.companyId ?? null,
        title: pick(TASK_TITLES[locale], step + projectIndex),
        description: pick(TASK_DESCRIPTIONS[locale], index),
        status: TASK_STATUSES[pick(STATUS_ORDER, index)],
        projectId: project.id,
        responsibleId: responsibleOf(index, project.companyId ?? null, TASKS),
        dueDate,
        milestone: false,
        recurrence: null,
        nextTaskId: null,
        ...projectTaskExtras(index, locale, dueDate),
      })
    }
  })
  PERSONAL_TITLES[locale].forEach((title, personalIndex) => {
    const companyId = companyOf(personalIndex)
    const owner = responsibleOf(tasks.length, companyId, TASKS)
    if (owner === null) return
    const index = tasks.length
    const dueDate = dueOf(today, personalIndex + 3)
    tasks.push({
      id: `tsk-${String(index + 1).padStart(3, "0")}`,
      version: 1,
      companyId,
      title,
      description: "",
      status: TASK_STATUSES[pick(STATUS_ORDER, personalIndex)],
      projectId: null,
      responsibleId: owner,
      dueDate,
      milestone: false,
      recurrence:
        personalIndex === MONTHLY_PERSONAL_TASK && dueDate
          ? monthlyFrom(dueDate)
          : null,
      nextTaskId: null,
    })
  })
  return { projects, tasks }
}
