import { setupServer } from "msw/node"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest"

import { createApiClient, isApiError } from "@/registry/lib/api"
import { setCompanyId } from "@/registry/lib/company-scope"
import { resetScenarios } from "@/registry/lib/mock-scenarios"
import {
  createPlatformHandlers,
  signInMock,
  type MockUser,
} from "@/registry/lib/mocks"
import type { Recurrence } from "@/registry/lib/recurrence"
import type { Task } from "@/registry/modules/I1-tasks/contract"
import { createTasksMocks } from "@/registry/modules/I1-tasks/mocks"

/**
 * Крок I1b (ADR-0115), моки: наступну задачу повтору створює сервер, коли задачу закрили, лише раз; `nextTaskId`
 * пише лише сервер і віддає у відповіді `PATCH`; повтор без строку — 422; фільтр віх. Правила — у
 * `tasks-recurrence.test.ts`.
 */
const ZONE = "Europe/Kyiv"
const weekly = (rule: string, start = "2026-11-30"): Recurrence => ({
  start,
  rule,
  timeZone: ZONE,
})
/** Щопонеділка від понеділка 30.11.2026. */
const MONDAYS = weekly("FREQ=WEEKLY;BYDAY=MO")

const BASE = "http://erp-tasks-recurrence.test/api/v1"
const COMPANY = "c1"

const person = (id: string, permissions: string[]): MockUser => ({
  id,
  name: id,
  email: `${id}@test.example`,
  password: "demo-password",
  totpCode: "111111",
  roles: [],
  permissions,
  companies: [{ id: COMPANY, name: "ТОВ «Тест»" }],
  companyId: COMPANY,
  factors: [],
})

const mocks = createTasksMocks({
  baseUrl: BASE,
  companyOf: () => COMPANY,
  responsibleOf: () => "boss",
})
const server = setupServer(
  ...createPlatformHandlers({
    users: [
      person("boss", ["tasks:*", "projects:*"]),
      person("mate", ["tasks:*", "projects:*"]),
    ],
    baseUrl: BASE,
  }),
  ...mocks.handlers,
)
const client = createApiClient({ baseUrl: BASE, getLanguage: () => "uk" })

const failureOf = async (promise: Promise<unknown>) => {
  const error: unknown = await promise.catch((caught: unknown) => caught)
  if (!isApiError(error)) throw new Error("expected ApiError")
  return error
}

/** Задача проекту з повтором щопонеділка від першого строку серії. */
const createRecurring = (patch: Record<string, unknown> = {}) =>
  client.post<Task>("/tasks", {
    title: "Звіт замовнику",
    projectId: "prj-001",
    dueDate: "2026-12-07",
    recurrence: MONDAYS,
    ...patch,
  })
const close = (task: Task, status = "done") =>
  client.patch<Task>(`/tasks/${task.id}`, { status, version: task.version })

describe("моки I1: наступна задача повтору", () => {
  beforeAll(() => {
    server.listen({ onUnhandledFrame: "error" })
  })
  beforeEach(() => {
    localStorage.clear()
    mocks.db.tasks.reset()
    mocks.db.projects.reset()
    setCompanyId(COMPANY)
    signInMock("boss")
  })
  afterEach(() => {
    resetScenarios()
    server.resetHandlers()
  })
  afterAll(() => {
    server.close()
    setCompanyId(null)
  })

  it("закриття створює наступну: копія з датою розкладу, `id` — у відповіді PATCH", async () => {
    // Строк далеко попереду: наступна дата — після нього, хоч би який сьогодні день.
    const task = await createRecurring({ dueDate: "2030-01-07" })
    const closed = await close(task)
    expect(closed.nextTaskId).toEqual(expect.any(String))
    // Відповідь — запис, яким його лишив сервер, з версією після запису `nextTaskId`.
    const stored = mocks.db.tasks.all().find(({ id }) => id === task.id)
    expect(closed.version).toBe(stored?.version)
    const next = await client.get<Task>(`/tasks/${closed.nextTaskId ?? ""}`)
    expect(next).toMatchObject({
      title: "Звіт замовнику",
      projectId: "prj-001",
      status: "todo",
      recurrence: MONDAYS,
      nextTaskId: null,
      dueDate: "2030-01-14",
    })
    // Версія з відповіді — та, що на сервері: наступна зміна без 409.
    const renamed = await client.patch<Task>(`/tasks/${task.id}`, {
      title: "Звіт",
      version: closed.version,
    })
    expect(renamed.title).toBe("Звіт")
  })

  it("«Скасовано» теж створює наступну; повторне закриття — ні", async () => {
    const task = await createRecurring()
    const cancelled = await close(task, "cancelled")
    expect(cancelled.nextTaskId).not.toBeNull()
    const count = mocks.db.tasks.all().length
    const reopened = await client.patch<Task>(`/tasks/${task.id}`, {
      status: "in_progress",
      version: cancelled.version,
    })
    const again = await close(reopened)
    expect(again.nextTaskId).toBe(cancelled.nextTaskId)
    expect(mocks.db.tasks.all()).toHaveLength(count)
  })

  it("без повтору, зміна без закриття й закінчений розклад — наступної немає", async () => {
    const plain = await createRecurring({ recurrence: null })
    expect((await close(plain)).nextTaskId).toBeNull()
    const task = await createRecurring()
    const renamed = await client.patch<Task>(`/tasks/${task.id}`, {
      title: "Інше",
      version: task.version,
    })
    expect(renamed.nextTaskId).toBeNull()
    const ended = await createRecurring({
      dueDate: "2026-12-07",
      recurrence: weekly("FREQ=WEEKLY;BYDAY=MO;COUNT=2"),
    })
    expect((await close(ended)).nextTaskId).toBeNull()
  })

  it("задача з правилом поза підмножиною закривається; наступної мок не створює", async () => {
    const task = await createRecurring()
    mocks.db.tasks.patch(task.id, {
      recurrence: weekly("FREQ=MONTHLY;BYDAY=2TU"),
    })
    const stored = mocks.db.tasks.all().find(({ id }) => id === task.id)
    if (!stored) throw new Error("no task")
    const closed = await close(stored)
    expect(closed).toMatchObject({ status: "done", nextTaskId: null })
  })

  it("задача проекту без відповідального — наступна теж без нього, а не на того, хто закрив", async () => {
    const task = await createRecurring()
    const unassigned = await client.patch<Task>(`/tasks/${task.id}`, {
      responsibleId: null,
      version: task.version,
    })
    expect(unassigned.responsibleId).toBeNull()
    const closed = await close(unassigned)
    const next = await client.get<Task>(`/tasks/${closed.nextTaskId ?? ""}`)
    expect(next.responsibleId).toBeNull()
  })

  it("задача, створена одразу закритою, теж дає наступну", async () => {
    const created = await createRecurring({ status: "done" })
    expect(created.nextTaskId).toEqual(expect.any(String))
  })

  it("закриття зі старою версією — 409 і жодної другої наступної", async () => {
    const task = await createRecurring()
    await close(task)
    const count = mocks.db.tasks.all().length
    const stale = await failureOf(close(task, "cancelled"))
    expect(stale.status).toBe(409)
    expect(mocks.db.tasks.all()).toHaveLength(count)
  })

  it("перенесення строку (календар) не закриває задачу й не зсуває перший день серії", async () => {
    const task = await createRecurring()
    const moved = await client.patch<Task>(`/tasks/${task.id}`, {
      dueDate: "2026-12-09",
      version: task.version,
    })
    expect(moved).toMatchObject({
      dueDate: "2026-12-09",
      recurrence: MONDAYS,
      nextTaskId: null,
    })
  })

  it("фільтр `milestone=true` — лише віхи", async () => {
    const { data } = await client.get<{ data: Task[] }>(
      "/tasks?milestone=true&perPage=100",
    )
    expect(data.length).toBeGreaterThan(0)
    expect(data.every((task) => task.milestone)).toBe(true)
  })

  it("`nextTaskId` з тіла запиту сервер не бере", async () => {
    const task = await createRecurring({ nextTaskId: "tsk-001" })
    expect(task.nextTaskId).toBeNull()
    const patched = await client.patch<Task>(`/tasks/${task.id}`, {
      nextTaskId: "tsk-002",
      version: task.version,
    })
    expect(patched.nextTaskId).toBeNull()
  })

  it("повтор без строку — 422 біля строку; перший день з часом — 422 біля повтору", async () => {
    const noDue = await failureOf(createRecurring({ dueDate: null }))
    expect(noDue.status).toBe(422)
    expect(noDue.fieldErrors).toEqual({ dueDate: "required" })
    const task = await createRecurring()
    const cleared = await failureOf(
      client.patch(`/tasks/${task.id}`, { dueDate: null, version: 1 }),
    )
    expect(cleared.fieldErrors).toEqual({ dueDate: "required" })
    const timed = await failureOf(
      createRecurring({
        recurrence: { ...MONDAYS, start: "2026-11-30T09:00" },
      }),
    )
    expect(timed.fieldErrors).toEqual({ recurrence: "invalid" })
  })

  it("особиста задача з повтором: наступна теж особиста й видна лише відповідальному", async () => {
    const task = await createRecurring({ projectId: null })
    const closed = await close(task)
    const next = await client.get<Task>(`/tasks/${closed.nextTaskId ?? ""}`)
    expect(next).toMatchObject({ projectId: null, responsibleId: "boss" })
    signInMock("mate")
    const hidden = await failureOf(client.get(`/tasks/${next.id}`))
    expect(hidden.status).toBe(404)
  })
})
