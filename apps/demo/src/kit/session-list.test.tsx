import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useState } from "react"

import {
  SessionList,
  type SessionItem,
  type SessionListProps,
} from "@/registry/erp/session-list"
import { markReauthCancelled } from "@/registry/lib/auth-failure"

/** Де виконано вхід (ADR-0119): свої й чужі сесії, вихід, причина відмови, фокус після зникнення рядка, стани. */

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}))

const session = (
  id: string,
  extra: Partial<SessionItem> = {},
): SessionItem => ({
  id,
  current: false,
  device: { type: "mobile", browser: "Safari", os: "iOS" },
  lastActiveAt: new Date(Date.now() - 3_600_000).toISOString(),
  user: { name: "Іван Петренко", email: "ivan@demo.example" },
  ...extra,
})
const CURRENT = session("s1", {
  current: true,
  device: { type: "desktop", browser: "Chrome", os: "macOS" },
})
const PHONE = session("s2")
const TABLET = session("s3", { device: { type: "tablet" } })

/** Список «сервера»: `onEnded` перечитує його без завершених сесій. */
function Sessions(props: Partial<SessionListProps>) {
  const [sessions, setSessions] = useState([CURRENT, PHONE, TABLET])
  return (
    <SessionList
      sessions={sessions}
      onEnd={() => Promise.resolve(undefined)}
      onEnded={(ended) => {
        setSessions((now) =>
          now.filter((s) => (ended ? s.id !== ended.id : s.current)),
        )
      }}
      {...props}
    />
  )
}

beforeEach(() => {
  vi.mocked(toast.success).mockClear()
  vi.mocked(toast.error).mockClear()
})

describe("SessionList: свої сесії", () => {
  it("на цьому пристрої «Вийти» немає; вихід прибирає рядок, фокус — на списку", async () => {
    const onEnd = vi.fn(() => Promise.resolve(undefined))
    const user = userEvent.setup()
    const { container } = render(<Sessions onEnd={onEnd} />)
    const rows = within(
      screen.getByRole("list", { name: "Де ви увійшли" }),
    ).getAllByRole("listitem")
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent("Цей пристрій")
    expect(rows[0]?.querySelector("button")).toBeNull()
    await user.click(
      screen.getByRole("button", { name: "Вийти на пристрої: Safari, iOS" }),
    )
    await waitFor(() => {
      expect(screen.getAllByRole("listitem")).toHaveLength(2)
    })
    expect(onEnd).toHaveBeenCalledWith(expect.objectContaining({ id: "s2" }))
    expect(toast.success).toHaveBeenCalledWith("Сесію на пристрої завершено")
    expect(container.querySelector('[data-slot="session-list"]')).toHaveFocus()
  })

  it("поки сервер завершує сесію, другий вихід не починається; відмова — сповіщення, рядок лишається", async () => {
    let answer: (value: { kind: "offline" }) => void = () => undefined
    const onEnd = vi.fn(
      () =>
        new Promise<{ kind: "offline" }>((resolve) => {
          answer = resolve
        }),
    )
    const user = userEvent.setup()
    render(<Sessions onEnd={onEnd} />)
    const phone = screen.getByRole("button", { name: /Safari, iOS/u })
    await user.click(phone)
    expect(phone).toHaveAttribute("aria-disabled", "true")
    expect(phone).toHaveFocus()
    expect(screen.getByRole("button", { name: /Планшет/u })).toBeDisabled()
    answer({ kind: "offline" })
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("Немає з'єднання з сервером")
    })
    expect(screen.getAllByRole("listitem")).toHaveLength(3)
    expect(phone).not.toHaveAttribute("aria-disabled", "true")
    expect(onEnd).toHaveBeenCalledTimes(1)
  })

  it("«Вийти на інших пристроях» — з підтвердженням; далі «Інших активних сесій немає»", async () => {
    const onEndOthers = vi.fn(() => Promise.resolve(undefined))
    const user = userEvent.setup()
    render(<Sessions onEndOthers={onEndOthers} />)
    await user.click(
      screen.getByRole("button", { name: "Вийти на інших пристроях" }),
    )
    const dialog = await screen.findByRole("alertdialog")
    expect(onEndOthers).not.toHaveBeenCalled()
    await user.click(
      within(dialog).getByRole("button", { name: "Вийти на інших пристроях" }),
    )
    expect(await screen.findByText("Інших активних сесій немає.")).toBeVisible()
    expect(onEndOthers).toHaveBeenCalledTimes(1)
    expect(screen.getAllByRole("listitem")).toHaveLength(1)
  })
})

describe("SessionList: стани й адміністратор", () => {
  it("скасували підтвердження паролем — «дію не виконано», без «Помилка сервера» й запису в консолі", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {})
    const cancelled = new Error("reauth_required")
    markReauthCancelled(cancelled)
    const user = userEvent.setup()
    render(<Sessions onEnd={() => Promise.reject(cancelled)} />)
    await user.click(screen.getByRole("button", { name: /Safari, iOS/u }))
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        "Дію не виконано: підтвердження скасовано",
      )
    })
    expect(logged).not.toHaveBeenCalled()
    logged.mockRestore()
  })

  it("owner=other — «Завершити» з іменем людини; без права — неактивна з причиною", () => {
    const { rerender } = render(<Sessions owner="other" showUser />)
    expect(
      screen.getByRole("button", {
        name: "Завершити сесію: Іван Петренко, Safari, iOS",
      }),
    ).toBeEnabled()
    expect(screen.getAllByText("Іван Петренко")).toHaveLength(3)
    rerender(<Sessions owner="other" deniedReason="Лише адміністратор" />)
    const denied = screen.getByRole("button", { name: /Safari, iOS/u })
    expect(denied).toHaveAttribute("aria-disabled", "true")
    expect(denied).toHaveAccessibleDescription("Лише адміністратор")
  })

  it("без права на чужі сесії «Вийти на інших пристроях» теж неактивна з причиною", () => {
    render(
      <Sessions
        owner="other"
        deniedReason="Лише адміністратор"
        onEndOthers={() => Promise.resolve(undefined)}
      />,
    )
    const others = screen.getByRole("button", {
      name: "Вийти на інших пристроях",
    })
    expect(others).toHaveAttribute("aria-disabled", "true")
    expect(others).toHaveAccessibleDescription("Лише адміністратор")
  })

  it("список не перечитався: сесію завершено, помилка — з повтором замість застарілого списку", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {})
    const user = userEvent.setup()
    const { rerender } = render(
      // Адаптер без типів повертає тіло відповіді: це успіх, а не відмова.
      <Sessions
        onEnd={() => Promise.resolve({ ok: true } as never)}
        onEnded={() => Promise.reject(new TypeError("offline"))}
      />,
    )
    await user.click(screen.getByRole("button", { name: /Safari, iOS/u }))
    await waitFor(() => {
      expect(logged).toHaveBeenCalledTimes(1)
    })
    expect(toast.success).toHaveBeenCalledTimes(1)
    expect(toast.error).not.toHaveBeenCalled()
    rerender(<Sessions isError onRetry={vi.fn()} />)
    expect(screen.queryByRole("list")).toBeNull()
    expect(screen.getByRole("button", { name: "Спробувати ще" })).toBeVisible()
    logged.mockRestore()
  })

  it("вантажиться — скелетон, помилка — повтор, порожньо — пояснення", async () => {
    const onRetry = vi.fn()
    const user = userEvent.setup()
    const { rerender } = render(<Sessions sessions={undefined} />)
    expect(screen.getByRole("status")).toHaveAttribute(
      "data-slot",
      "section-skeleton",
    )
    rerender(<Sessions sessions={undefined} isError onRetry={onRetry} />)
    await user.click(screen.getByRole("button", { name: "Спробувати ще" }))
    expect(onRetry).toHaveBeenCalledTimes(1)
    rerender(<Sessions sessions={[]} />)
    expect(screen.getByText("Активних сесій немає.")).toBeVisible()
  })
})
