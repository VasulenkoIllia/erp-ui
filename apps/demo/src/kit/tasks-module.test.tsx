import { QueryClient } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

import { AccessButton } from "@/registry/erp/access-button"
import { CoreAdminContext, type AuthProvider } from "@/registry/lib/ra-core"
import { createTasksModule } from "@/registry/modules/I1-tasks"
import {
  CLOSED_TASK_STATUSES,
  isOpenTaskStatus,
  projectSchemaFor,
  taskSchemaFor,
  TITLE_MAX_LENGTH,
} from "@/registry/modules/I1-tasks/contract"
import { createTasksFixtures } from "@/registry/modules/I1-tasks/fixtures"
import { projectOfFilter } from "@/registry/modules/I1-tasks/components/task-board"

/** Крок I1a (ADR-0114): фабрика модуля I1, схема задачі, засів і кнопка дії з правом `AccessButton`. */

describe("модуль I1: фабрика", () => {
  it("адреси від basePath, сторінки кошика раніше за картку, меню з правом читання", () => {
    const module = createTasksModule({ basePath: "/work" })
    expect(module.id).toBe("I1")
    expect(module.paths.projectTasks("prj 1")).toBe(
      "/work/tasks?tab=all&projectId=prj+1",
    )
    expect(module.routes.map((route) => route.path)).toEqual([
      "/work/tasks",
      "/work/tasks/trash",
      "/work/tasks/:id",
      "/work/projects",
      "/work/projects/trash",
      "/work/projects/:id",
      "/work",
    ])
    expect(module.nav).toEqual([
      expect.objectContaining({
        href: "/work/tasks",
        access: { resource: "tasks", action: "read" },
      }),
      expect.objectContaining({
        href: "/work/projects",
        access: { resource: "projects", action: "read" },
      }),
    ])
    expect(module.resources.map((resource) => resource.name)).toEqual([
      "tasks",
      "projects",
    ])
  })
})

describe("projectOfFilter", () => {
  it("проект нової задачі — лише один вибраний; без нього, з кількома й «без проекту» — особиста", () => {
    expect(projectOfFilter({ projectId: "prj-1" })).toBe("prj-1")
    expect(projectOfFilter({ projectId: ["prj-1"] })).toBe("prj-1")
    expect(projectOfFilter({ projectId: ["prj-1", "prj-2"] })).toBeNull()
    expect(projectOfFilter({ projectId: "null" })).toBeNull()
    expect(projectOfFilter({ projectId: "" })).toBeNull()
    expect(projectOfFilter({})).toBeNull()
  })
})

describe("модуль I1: контракт", () => {
  it("задача: без проекту — особиста, етап і строк за замовчуванням", () => {
    const task = taskSchemaFor().parse({ id: "t", version: 1, title: " Т " })
    expect(task).toMatchObject({
      title: "Т",
      projectId: null,
      status: "todo",
      dueDate: null,
      description: "",
    })
  })

  it("строк — лише календарний день; назва не довша за межу", () => {
    const schema = taskSchemaFor()
    const base = { id: "t", version: 1, title: "Т" }
    expect(
      schema.safeParse({ ...base, dueDate: "2026-12-01T10:00:00Z" }).success,
    ).toBe(false)
    expect(schema.safeParse({ ...base, dueDate: "2026-12-01" }).success).toBe(
      true,
    )
    expect(
      schema.safeParse({ ...base, title: "я".repeat(TITLE_MAX_LENGTH + 1) })
        .success,
    ).toBe(false)
  })

  it("етап розширення проекту — у схемі й відкритий; закриті — лише модуля", () => {
    const schema = taskSchemaFor({
      statuses: {
        add: [{ id: "review", label: { uk: "Перевірка" }, tone: "info" }],
      },
    })
    expect(
      schema.safeParse({ id: "t", version: 1, title: "Т", status: "review" })
        .success,
    ).toBe(true)
    expect(isOpenTaskStatus("review")).toBe(true)
    expect(CLOSED_TASK_STATUSES.every((s) => !isOpenTaskStatus(s))).toBe(true)
    expect(
      projectSchemaFor().parse({ id: "p", version: 1, name: "П" }).status,
    ).toBe("active")
  })

  it("засів: особиста задача без відповідального не потрапляє, строки від `today`", () => {
    const empty = createTasksFixtures({ today: "2026-12-01" })
    expect(empty.tasks.every((task) => task.projectId !== null)).toBe(true)
    const owned = createTasksFixtures({
      today: "2026-12-01",
      responsibleOf: () => "u1",
    })
    const personal = owned.tasks.filter((task) => task.projectId === null)
    expect(personal.length).toBeGreaterThan(0)
    expect(new Set(owned.tasks.map((task) => task.id)).size).toBe(
      owned.tasks.length,
    )
    expect(owned.projects[0]?.dueDate).toBe("2026-12-11")
  })
})

function renderButton(
  can: boolean,
  props: Partial<React.ComponentProps<typeof AccessButton>> = {},
) {
  const authProvider: AuthProvider = {
    login: () => Promise.resolve(),
    logout: () => Promise.resolve(),
    checkAuth: () => Promise.resolve(),
    checkError: () => Promise.resolve(),
    canAccess: () => Promise.resolve(can),
  }
  const onClick = vi.fn()
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <CoreAdminContext
        queryClient={new QueryClient()}
        authProvider={authProvider}
      >
        {children}
      </CoreAdminContext>
    )
  }
  render(
    <AccessButton
      resource="tasks"
      action="update"
      icon="edit"
      label="Змінити"
      deniedReason="Немає права змінювати задачі"
      onClick={onClick}
      {...props}
    />,
    { wrapper: Wrapper },
  )
  return onClick
}

describe("AccessButton", () => {
  it("з правом — звичайна кнопка", async () => {
    const onClick = renderButton(true)
    await userEvent.click(
      await screen.findByRole("button", { name: "Змінити" }),
    )
    expect(onClick).toHaveBeenCalledOnce()
  })

  it("без права — неактивна з причиною ролі", async () => {
    const onClick = renderButton(false)
    const button = await screen.findByRole("button", { name: "Змінити" })
    expect(button).toHaveAttribute("aria-disabled", "true")
    expect(button).toHaveAccessibleDescription("Немає права змінювати задачі")
    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it("позначка сервера на записі — причина запису замість причини ролі", async () => {
    renderButton(true, {
      record: { id: "t", deniedActions: { update: "own" } },
    })
    const button = await screen.findByRole("button", { name: "Змінити" })
    expect(button).toHaveAttribute("aria-disabled", "true")
    expect(button).not.toHaveAccessibleDescription(
      "Немає права змінювати задачі",
    )
  })

  it("запис редагує інша людина — та сама кнопка, фокусна, з причиною", async () => {
    const onClick = renderButton(true, { lockReason: "Редагує Олена" })
    const button = await screen.findByRole("button", { name: "Змінити" })
    expect(button).toHaveAttribute("aria-disabled", "true")
    expect(button).toHaveAccessibleDescription("Редагує Олена")
    button.focus()
    expect(button).toHaveFocus()
    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })
})
