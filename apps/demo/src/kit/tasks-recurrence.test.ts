import { describe, expect, it } from "vitest"

import type { Recurrence } from "@/registry/lib/recurrence"
import { recurrenceDraft } from "@/registry/lib/recurrence-draft"
import { taskRecurrencePayload } from "@/registry/modules/I1-tasks/components/task-recurrence"
import type { Task } from "@/registry/modules/I1-tasks/contract"
import { createTasksFixtures } from "@/registry/modules/I1-tasks/fixtures"
import {
  closesRecurringTask,
  nextTaskDueDate,
  nextTaskOf,
  taskRecurrenceErrors,
} from "@/registry/modules/I1-tasks/next-task-rules"

/**
 * Крок I1b (ADR-0115), правила без сервера: строк наступної — перша дата розкладу після строку закритої й після
 * сьогодні; лише раз; повтор потребує строку; копія за білим списком; повтор у запиті форми; засів. Моки — у
 * `tasks-recurrence-mocks.test.ts`.
 */
const ZONE = "Europe/Kyiv"
const weekly = (rule: string, start = "2026-11-30"): Recurrence => ({
  start,
  rule,
  timeZone: ZONE,
})
/** Щопонеділка від понеділка 30.11.2026. */
const MONDAYS = weekly("FREQ=WEEKLY;BYDAY=MO")

describe("nextTaskDueDate", () => {
  it("закрили вчасно — наступна дата розкладу після строку", () => {
    expect(nextTaskDueDate(MONDAYS, "2026-12-07", "2026-12-07")).toBe(
      "2026-12-14",
    )
  })

  it("закрили заздалегідь — після строку, а не після сьогодні", () => {
    expect(nextTaskDueDate(MONDAYS, "2026-12-14", "2026-12-09")).toBe(
      "2026-12-21",
    )
  })

  it("запізнились — найближча дата після сьогодні, без пропущених", () => {
    expect(nextTaskDueDate(MONDAYS, "2026-12-07", "2026-12-30")).toBe(
      "2027-01-04",
    )
    // Сьогодні понеділок: цей понеділок минув разом із закриттям — наступний.
    expect(nextTaskDueDate(MONDAYS, "2026-12-07", "2026-12-28")).toBe(
      "2027-01-04",
    )
  })

  it("розклад закінчився (`COUNT`, `UNTIL`) — наступної немає", () => {
    const twice = weekly("FREQ=WEEKLY;BYDAY=MO;COUNT=2")
    expect(nextTaskDueDate(twice, "2026-11-30", "2026-11-30")).toBe(
      "2026-12-07",
    )
    expect(nextTaskDueDate(twice, "2026-12-07", "2026-12-07")).toBeNull()
    const untilTenth = weekly("FREQ=DAILY;UNTIL=20261210", "2026-12-01")
    expect(nextTaskDueDate(untilTenth, "2026-12-10", "2026-12-10")).toBeNull()
  })

  it("31-ше пропускає коротші місяці; правило поза підмножиною — немає", () => {
    const thirtyFirst = weekly("FREQ=MONTHLY;BYMONTHDAY=31", "2027-01-31")
    expect(nextTaskDueDate(thirtyFirst, "2027-01-31", "2027-01-31")).toBe(
      "2027-03-31",
    )
    const secondTuesday = weekly("FREQ=MONTHLY;BYDAY=2TU")
    expect(nextTaskDueDate(secondTuesday, "2026-12-08", "2026-12-08")).toBe(
      null,
    )
  })

  it("строку немає (давній запис) чи це мітка з часом — від сьогодні", () => {
    expect(nextTaskDueDate(MONDAYS, null, "2026-12-09")).toBe("2026-12-14")
    expect(nextTaskDueDate(MONDAYS, "2027-01-05T00:00:00Z", "2026-12-09")).toBe(
      "2026-12-14",
    )
  })
})

describe("closesRecurringTask", () => {
  const task = {
    status: "done",
    recurrence: MONDAYS,
    nextTaskId: null,
  } as const

  it("з відкритого етапу в закритий, з повтором і без наступної", () => {
    expect(closesRecurringTask(task, { status: "todo" })).toBe(true)
    expect(closesRecurringTask({ ...task, status: "cancelled" }, task)).toBe(
      false,
    )
    expect(closesRecurringTask({ ...task, status: "cancelled" })).toBe(true)
    expect(closesRecurringTask({ ...task, nextTaskId: "t2" })).toBe(false)
    expect(closesRecurringTask({ ...task, recurrence: null })).toBe(false)
    // Етап розширення проекту лічиться відкритим.
    expect(closesRecurringTask(task, { status: "review" })).toBe(true)
    expect(
      closesRecurringTask({ ...task, status: "review" }, { status: "todo" }),
    ).toBe(false)
  })
})

describe("taskRecurrenceErrors: лише зміна", () => {
  it("збережене правило поза підмножиною й повтор без строку не заважають іншим змінам", () => {
    const foreign = {
      recurrence: weekly("FREQ=MONTHLY;BYDAY=2TU"),
      dueDate: null,
      status: "todo",
    }
    expect(taskRecurrenceErrors({ ...foreign, status: "done" }, foreign)).toBe(
      undefined,
    )
    // Той самий повтор із ключами в іншому порядку (так віддає `jsonb`) — не зміна.
    const reordered = {
      ...foreign,
      recurrence: {
        timeZone: ZONE,
        rule: "FREQ=MONTHLY;BYDAY=2TU",
        start: "2026-11-30",
      },
    }
    expect(taskRecurrenceErrors(reordered, foreign)).toBe(undefined)
    // Змінили сам повтор чи прибрали строк — перевірка, як для нового.
    expect(
      taskRecurrenceErrors(
        { ...foreign, recurrence: weekly("FREQ=HOURLY") },
        foreign,
      ),
    ).toEqual({ recurrence: "invalid" })
    const valid = { recurrence: MONDAYS, dueDate: "2026-12-07" }
    expect(taskRecurrenceErrors({ ...valid, dueDate: null }, valid)).toEqual({
      dueDate: "required",
    })
  })
})

describe("taskRecurrenceErrors", () => {
  it("повтор потребує строку; правило з підмножини й перший день без часу", () => {
    expect(taskRecurrenceErrors({ recurrence: null, dueDate: null })).toBe(
      undefined,
    )
    expect(
      taskRecurrenceErrors({ recurrence: MONDAYS, dueDate: "2026-12-07" }),
    ).toBe(undefined)
    expect(
      taskRecurrenceErrors({ recurrence: MONDAYS, dueDate: null }),
    ).toEqual({ dueDate: "required" })
    expect(
      taskRecurrenceErrors({
        recurrence: { ...MONDAYS, start: "2026-11-30T09:00" },
        dueDate: "2026-12-07",
      }),
    ).toEqual({ recurrence: "invalid" })
    expect(
      taskRecurrenceErrors({
        recurrence: { ...MONDAYS, rule: "FREQ=HOURLY" },
        dueDate: "2026-12-07",
      }),
    ).toEqual({ recurrence: "invalid" })
  })
})

describe("nextTaskOf", () => {
  it("копія закритої з новим строком: поля модуля й розширення, без службових полів рядка", () => {
    const closed = {
      id: "t1",
      version: 4,
      companyId: "c1",
      pinned: true,
      title: "Звіт",
      description: "Щотижня",
      status: "done",
      projectId: "p1",
      responsibleId: "u1",
      dueDate: "2026-12-07",
      milestone: true,
      recurrence: MONDAYS,
      nextTaskId: null,
      region: "west",
      createdBy: "u9",
      position: 3,
    }
    expect(nextTaskOf(closed, "2026-12-14", ["region"])).toEqual({
      title: "Звіт",
      description: "Щотижня",
      status: "todo",
      projectId: "p1",
      responsibleId: "u1",
      dueDate: "2026-12-14",
      milestone: true,
      recurrence: MONDAYS,
      nextTaskId: null,
      region: "west",
    })
  })
})

describe("taskRecurrencePayload: повтор у запиті форми", () => {
  /** Чернетка «щопонеділка» і строк у формі. */
  const values = (dueDate: string) => ({
    dueDate,
    recurrence: recurrenceDraft(MONDAYS, dueDate),
  })
  const stored = { recurrence: MONDAYS } as Task

  it("новий повтор починається зі строку у формі, пояс — компанії", () => {
    expect(
      taskRecurrencePayload(
        values("2026-12-14"),
        ["recurrence"],
        undefined,
        "Europe/Berlin",
      ),
    ).toEqual({
      recurrence: {
        start: "2026-12-14",
        rule: MONDAYS.rule,
        timeZone: "Europe/Berlin",
      },
    })
  })

  it("змінений повтор тримає свій перший день і пояс, хоч строк перенесли", () => {
    expect(
      taskRecurrencePayload(
        values("2026-12-21"),
        ["recurrence"],
        stored,
        "Europe/Berlin",
      ),
    ).toEqual({ recurrence: MONDAYS })
  })

  it("повтор не змінювали — у запиті його немає; «Не повторювати» — `null`", () => {
    expect(
      taskRecurrencePayload(
        values("2026-12-21"),
        ["title", "dueDate"],
        stored,
        ZONE,
      ),
    ).toEqual({})
    const none = {
      dueDate: "2026-12-21",
      recurrence: recurrenceDraft(null, "2026-12-21"),
    }
    expect(taskRecurrencePayload(none, ["recurrence"], stored, ZONE)).toEqual({
      recurrence: null,
    })
  })
})

describe("засів: віхи й повтори", () => {
  it("три віхи в проектах, щотижнева задача проекту й щомісячна особиста", () => {
    const { tasks } = createTasksFixtures({
      today: "2026-12-02",
      responsibleOf: () => "u1",
    })
    expect(tasks.filter((task) => task.milestone)).toHaveLength(3)
    const recurring = tasks.filter((task) => task.recurrence)
    expect(recurring.map((task) => task.projectId === null)).toEqual([
      false,
      true,
    ])
    for (const task of recurring)
      expect(
        taskRecurrenceErrors({
          recurrence: task.recurrence,
          dueDate: task.dueDate,
        }),
      ).toBe(undefined)
    // Щотижнева — у день строку, серія почалась два тижні тому.
    expect(recurring[0]).toMatchObject({
      dueDate: "2026-12-02",
      recurrence: { start: "2026-11-18", rule: "FREQ=WEEKLY;BYDAY=WE" },
    })
  })
})
