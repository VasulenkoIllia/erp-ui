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
import type { AuditEvent } from "@/registry/lib/audit"
import { setCompanyId } from "@/registry/lib/company-scope"
import { resetScenarios } from "@/registry/lib/mock-scenarios"
import { createTrashMocks } from "@/registry/lib/mock-trash"
import {
  createPlatformHandlers,
  createResourceHandlers,
  mockRecordTitle,
  signInMock,
  subscribeMockEvents,
  type MockUser,
} from "@/registry/lib/mocks"
import { createTrashApi } from "@/registry/lib/trash"
import {
  isPersonalTask,
  isTaskVisibleTo,
  TASKS,
  taskSchemaFor,
  type Task,
} from "@/registry/modules/I1-tasks/contract"
import { createTasksMocks } from "@/registry/modules/I1-tasks/mocks"

/**
 * Крок I1a (ADR-0114), моки модуля I1: особисту задачу (без проекту) бачить лише відповідальний, і
 * людина з правом на всі задачі теж ні; проект задачі — проект компанії; журнал і подія особистої
 * задачі без назви й змін; кошик чужої особистої задачі не показує.
 */
const BASE = "http://erp-tasks.test/api/v1"
const COMPANY = "c1"
const OTHER = "c2"
const PEOPLE = ["boss", "own", "mate"] as const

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

const users = [
  person("boss", ["tasks:*", "projects:*", "audit:read"]),
  person("own", [
    "tasks:read:own",
    "tasks:create",
    "tasks:update:own",
    "tasks:delete:own",
    "projects:read",
  ]),
  person("mate", ["tasks:*", "projects:*"]),
  // Без права на задачі: тримати особисту задачу не може.
  person("guest", ["projects:read"]),
]

const trash = createTrashMocks({ baseUrl: BASE })
const mocks = createTasksMocks({
  baseUrl: BASE,
  today: "2026-12-01",
  // Останній проект засіву — іншої компанії: його задачі з c1 не видно, а проект не підходить.
  companyOf: (index) => (index === 5 ? OTHER : COMPANY),
  responsibleOf: (index) => PEOPLE[index % PEOPLE.length] ?? null,
  trash: { bin: trash.bin },
})
const server = setupServer(
  ...createPlatformHandlers({ users, baseUrl: BASE }),
  ...trash.handlers,
  ...mocks.handlers,
)
const client = createApiClient({ baseUrl: BASE, getLanguage: () => "uk" })
const trashApi = createTrashApi(client)

const statusOf = async (promise: Promise<unknown>) => {
  const error: unknown = await promise.then(
    () => undefined,
    (caught: unknown) => caught,
  )
  if (error === undefined) return 200
  if (!isApiError(error))
    throw new Error("unexpected failure", { cause: error })
  return error.status
}
const failureOf = async (promise: Promise<unknown>) => {
  const error: unknown = await promise.catch((caught: unknown) => caught)
  if (!isApiError(error)) throw new Error("expected ApiError")
  return error
}
const listTasks = (query = "") =>
  client.get<{ data: Task[]; total: number }>(`/tasks${query}`)
const ids = (tasks: readonly Task[]) => tasks.map((task) => task.id).sort()

/** Задачі засіву компанії c1 (особисті й проектні) за відповідальним. */
const seeded = (filter: (task: Task) => boolean) =>
  mocks.db.tasks
    .all()
    .filter((task) => task.companyId === COMPANY && filter(task))
const personalOf = (userId: string) =>
  seeded((task) => isPersonalTask(task) && task.responsibleId === userId)
const firstPersonal = (userId: string) => {
  const [task] = personalOf(userId)
  if (!task) throw new Error(`no personal task of ${userId}`)
  return task
}
const auditOf = async (id: string) =>
  (
    await client.get<{ data: AuditEvent[] }>("/audit-events", {
      query: new URLSearchParams({ targetType: TASKS, targetId: id }),
    })
  ).data

describe("модуль I1: особисті задачі в моках", () => {
  beforeAll(() => {
    server.listen({ onUnhandledFrame: "error" })
  })
  beforeEach(() => {
    localStorage.clear()
    trash.reset()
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

  it("засів: у кожного є особисті задачі, є задачі іншої компанії", () => {
    for (const userId of PEOPLE)
      expect(personalOf(userId).length).toBeGreaterThan(0)
    expect(mocks.db.tasks.all().some((task) => task.companyId === OTHER)).toBe(
      true,
    )
  })

  it("право на всі задачі: проектні всі, особисті — лише свої", async () => {
    const { data, total } = await listTasks("?perPage=100")
    const expected = seeded(
      (task) => !isPersonalTask(task) || task.responsibleId === "boss",
    )
    expect(ids(data)).toEqual(ids(expected))
    expect(total).toBe(expected.length)
  })

  it("чужа особиста задача — 404 на картку, закріплення, зміну й видалення", async () => {
    const foreign = firstPersonal("mate")
    const path = `/tasks/${foreign.id}`
    expect(await statusOf(client.get(path))).toBe(404)
    expect(await statusOf(client.put(`${path}/pin`))).toBe(404)
    expect(await statusOf(client.patch(path, { title: "Х", version: 1 }))).toBe(
      404,
    )
    expect(await statusOf(client.delete(path))).toBe(404)
    expect(
      (await listTasks(`?id=${foreign.id}`)).data.map((task) => task.id),
    ).toEqual([])
  })

  it("вкладка «Особисті» (`projectId=null`) — лише свої особисті", async () => {
    signInMock("own")
    const { data } = await listTasks("?projectId=null&perPage=100")
    expect(ids(data)).toEqual(ids(personalOf("own")))
  })

  it("нова задача без проекту — особиста автора, і з порожнім відповідальним", async () => {
    signInMock("own")
    const created = await client.post<Task>("/tasks", {
      title: "Своє",
      projectId: null,
      responsibleId: null,
    })
    expect(created).toMatchObject({ projectId: null, responsibleId: "own" })
    signInMock("boss")
    expect(await statusOf(client.get(`/tasks/${created.id}`))).toBe(404)
  })

  it("задача без проекту й без відповідального — 422 `responsibleId: required`", async () => {
    const [task] = seeded((t) => !isPersonalTask(t))
    if (!task) throw new Error("no project task")
    const error = await failureOf(
      client.patch(`/tasks/${task.id}`, {
        projectId: null,
        responsibleId: null,
        version: task.version,
      }),
    )
    expect(error.status).toBe(422)
    expect(error.fieldErrors).toEqual({ responsibleId: "required" })
    const mine = firstPersonal("boss")
    const cleared = await failureOf(
      client.patch(`/tasks/${mine.id}`, {
        responsibleId: null,
        version: mine.version,
      }),
    )
    expect(cleared.fieldErrors).toEqual({ responsibleId: "required" })
  })

  it("проект задачі — проект компанії запиту, інакше 422 `projectId: invalid`", async () => {
    const [task] = seeded((t) => !isPersonalTask(t))
    if (!task) throw new Error("no project task")
    for (const projectId of ["prj-006", "prj-999"]) {
      const error = await failureOf(
        client.patch(`/tasks/${task.id}`, { projectId, version: task.version }),
      )
      expect(error.status).toBe(422)
      expect(error.fieldErrors).toEqual({ projectId: "invalid" })
    }
    const moved = await client.patch<Task>(`/tasks/${task.id}`, {
      projectId: "prj-002",
      version: task.version,
    })
    expect(moved.projectId).toBe("prj-002")
  })

  it("задача стає особистою на людину без права на задачі — 422 `responsibleId: invalid`", async () => {
    const [task] = seeded((t) => !isPersonalTask(t))
    if (!task) throw new Error("no project task")
    // Відповідальний, що втратив право, лишився в записі: зміна, яка робить задачу особистою, його
    // перевіряє. Пряма зміна в обхід перевірки передачі — як стан після зміни ролі людини.
    const stored = mocks.db.tasks.all().find((t) => t.id === task.id)
    if (!stored) throw new Error("no stored task")
    stored.responsibleId = "guest"
    const error = await failureOf(
      client.patch(`/tasks/${task.id}`, {
        projectId: null,
        version: stored.version,
      }),
    )
    expect(error.status).toBe(422)
    expect(error.fieldErrors).toEqual({ responsibleId: "invalid" })
  })

  it("назва особистої задачі в полях-записах інших ресурсів — не показується", () => {
    const personal = firstPersonal("boss")
    const [shared] = seeded((t) => !isPersonalTask(t))
    expect(mockRecordTitle(TASKS, personal.id)).toBeUndefined()
    expect(mockRecordTitle(TASKS, shared?.id ?? "")).toBe(shared?.title)
  })

  it("передача особистої задачі колезі: автор із правом на всі задачі втрачає доступ", async () => {
    const mine = firstPersonal("boss")
    await client.patch(`/tasks/${mine.id}`, {
      responsibleId: "mate",
      version: mine.version,
    })
    expect(await statusOf(client.get(`/tasks/${mine.id}`))).toBe(404)
    signInMock("mate")
    expect(await statusOf(client.get(`/tasks/${mine.id}`))).toBe(200)
  })

  it("журнал і подія особистої задачі — без назви й змін; проектної — з ними", async () => {
    const events: unknown[] = []
    const stop = subscribeMockEvents((event) => {
      events.push(event.data)
    })
    const personal = firstPersonal("boss")
    await client.patch(`/tasks/${personal.id}`, {
      title: "Таємне",
      version: personal.version,
    })
    const [shared] = seeded((t) => !isPersonalTask(t))
    if (!shared) throw new Error("no project task")
    await client.patch(`/tasks/${shared.id}`, {
      title: "Відкрите",
      version: shared.version,
    })
    stop()
    expect(events[0]).toEqual({
      id: personal.id,
      version: personal.version + 1,
    })
    expect(events[1]).toMatchObject({ id: shared.id, title: "Відкрите" })
    const [hidden] = await auditOf(personal.id)
    expect(hidden?.target).toEqual({ type: TASKS, id: personal.id })
    expect(hidden?.changes).toBeUndefined()
    const [open] = await auditOf(shared.id)
    expect(open?.target?.name).toBe("Відкрите")
    expect(open?.changes?.length).toBeGreaterThan(0)
  })

  it("задача, що виходить із проекту чи повертається, — журнал без назви й змін обидва рази", async () => {
    const [shared] = seeded(
      (t) => !isPersonalTask(t) && t.responsibleId === "boss",
    )
    if (!shared) throw new Error("no project task of boss")
    const left = await client.patch<Task>(`/tasks/${shared.id}`, {
      projectId: null,
      version: shared.version,
    })
    await client.patch(`/tasks/${shared.id}`, {
      projectId: "prj-002",
      version: left.version,
    })
    const events = await auditOf(shared.id)
    expect(events).toHaveLength(2)
    for (const event of events) {
      expect(event.target).toEqual({ type: TASKS, id: shared.id })
      expect(event.changes).toBeUndefined()
    }
  })

  it("кошик: видалену особисту задачу бачить лише її відповідальний", async () => {
    const theirs = firstPersonal("mate")
    signInMock("mate")
    await client.delete(`/tasks/${theirs.id}`)
    const inTrash = async () =>
      (await trashApi.list(TASKS, 1, 50)).data.map((entry) => entry.id)
    expect(await inTrash()).toContain(theirs.id)
    signInMock("boss")
    expect(await inTrash()).not.toContain(theirs.id)
    expect(await statusOf(trashApi.restore(TASKS, theirs.id))).toBe(404)
  })
})

describe("isTaskVisibleTo", () => {
  const task = (patch: Partial<Task>): Task => ({
    id: "t",
    version: 1,
    companyId: COMPANY,
    title: "Т",
    description: "",
    status: "todo",
    projectId: "p",
    milestone: false,
    recurrence: null,
    nextTaskId: null,
    responsibleId: "a",
    dueDate: null,
    ...patch,
  })

  it("проектна — за правом ролі, особиста — лише відповідальному", () => {
    expect(isTaskVisibleTo(task({}), "b", "all")).toBe(true)
    expect(isTaskVisibleTo(task({}), "b", "own")).toBe(false)
    expect(isTaskVisibleTo(task({}), "a", "own")).toBe(true)
    expect(isTaskVisibleTo(task({ projectId: null }), "b", "all")).toBe(false)
    expect(isTaskVisibleTo(task({ projectId: null }), "a", "own")).toBe(true)
    expect(isTaskVisibleTo(task({}), "a", null)).toBe(false)
  })
})

describe("createResourceHandlers: особистий запис", () => {
  it("без поля відповідального — помилка опису ресурсу, а не невидимі записи", () => {
    expect(() =>
      createResourceHandlers<Task>({
        resource: "notes-personal",
        schema: taskSchemaFor(),
        data: [],
        personal: isPersonalTask,
      }),
    ).toThrow(/responsibleField/)
  })
})
