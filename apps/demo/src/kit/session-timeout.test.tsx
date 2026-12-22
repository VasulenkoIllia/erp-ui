import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  SessionTimeout,
  type SessionTimeoutProps,
} from "@/registry/erp/session-timeout"
import { broadcastAuthEvent, lastActivity } from "@/registry/lib/session"

/** Автовихід (ADR-0119): відлік, «Продовжити», «Вийти», кінець часу один раз, стара активність, без сховища. */

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}))

const ACTIVITY_KEY = "erp-ui:last-activity"
const DAY_MS = 24 * 3_600_000
/** Остання активність вкладки живе в модулі, а час назад не йде: кожен тест починається пізніше за попередній. */
let start = new Date("2026-12-22T09:00:00Z").getTime()

function renderTimeout(props: Partial<SessionTimeoutProps> = {}) {
  const handlers = {
    onExtend: vi.fn(() => Promise.resolve()),
    onSignOut: vi.fn(() => Promise.resolve()),
    onExpire: vi.fn(),
  }
  render(<SessionTimeout {...handlers} {...props} />)
  return handlers
}

const pass = (seconds: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(seconds * 1000)
  })
const warning = () => screen.queryByRole("alertdialog")

beforeEach(() => {
  start += 10 * DAY_MS
  vi.useFakeTimers({ shouldAdvanceTime: true, now: start })
  localStorage.removeItem(ACTIVITY_KEY)
  // Людина щойно увійшла.
  broadcastAuthEvent({ type: "login" })
  vi.mocked(toast.error).mockClear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("SessionTimeout", () => {
  it("бездіяльність: за хвилину — попередження з відліком, на нулі — onExpire один раз", async () => {
    const { onExpire } = renderTimeout({ idleMinutes: 2 })
    await pass(50)
    expect(warning()).toBeNull()
    await pass(20)
    expect(warning()).toHaveAccessibleName("Ви ще тут?")
    expect(warning()).toHaveAccessibleDescription(
      /Через 0:5\d ми вийдемо з акаунта/u,
    )
    await pass(70)
    expect(onExpire).toHaveBeenCalledTimes(1)
    expect(warning()).toBeNull()
    await pass(30)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })

  it("сторінку відкрили знову після ночі — виводить одразу; після входу вчорашня позначка не рахується", async () => {
    vi.setSystemTime(start + DAY_MS)
    const reopened = renderTimeout({ idleMinutes: 30 })
    await pass(1)
    expect(reopened.onExpire).toHaveBeenCalledTimes(1)
    cleanup()

    vi.setSystemTime(start + 2 * DAY_MS)
    broadcastAuthEvent({ type: "login" })
    const signedIn = renderTimeout({ idleMinutes: 30 })
    await pass(5)
    expect(signedIn.onExpire).not.toHaveBeenCalled()
    expect(warning()).toBeNull()
  })

  it("фокус — на «Продовжити роботу»: пробіл того, хто друкує, не виводить", async () => {
    const { onSignOut } = renderTimeout({
      expiresAt: new Date(Date.now() + 40_000).toISOString(),
    })
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Продовжити роботу" }),
      ).toHaveFocus()
    })
    expect(onSignOut).not.toHaveBeenCalled()
  })

  it("«Вийти» натиснули, а сервер мовчить — на нулі дані однаково зникають", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const onSignOut = vi.fn(() => new Promise(() => undefined))
    const { onExpire } = renderTimeout({
      expiresAt: new Date(Date.now() + 30_000).toISOString(),
      onSignOut,
    })
    const signOut = screen.getByRole("button", { name: "Вийти" })
    await user.click(signOut)
    await user.click(signOut)
    expect(onSignOut).toHaveBeenCalledTimes(1)
    await pass(35)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })

  it("«Продовжити роботу» — запит і новий відлік; збій запиту роботи не перериває", async () => {
    const onExtend = vi.fn(() => Promise.reject(new TypeError("offline")))
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { onExpire } = renderTimeout({ idleMinutes: 2, onExtend })
    await pass(80)
    await user.click(screen.getByRole("button", { name: "Продовжити роботу" }))
    await pass(50)
    expect(onExtend).toHaveBeenCalledTimes(1)
    expect(onExpire).not.toHaveBeenCalled()
    expect(warning()).toBeNull()
  })

  it("кінець сесії на сервері — інший заголовок; нерозібраний час не виганяє", async () => {
    renderTimeout({ expiresAt: new Date(start + 40_000).toISOString() })
    expect(warning()).toHaveAccessibleName("Сесія скоро закінчиться")
    const { onExpire } = renderTimeout({ expiresAt: "завтра" })
    await pass(5)
    expect(onExpire).not.toHaveBeenCalled()
  })

  it("«Вийти» не вдалося — сповіщення, а час, що скінчився, однаково виводить", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const onSignOut = vi.fn(() => Promise.reject(new TypeError("offline")))
    const { onExpire } = renderTimeout({
      expiresAt: new Date(start + 30_000).toISOString(),
      onSignOut,
    })
    await user.click(screen.getByRole("button", { name: "Вийти" }))
    expect(toast.error).toHaveBeenCalledWith(
      "Не вдалося вийти. Перевірте з'єднання й спробуйте ще раз.",
    )
    await pass(35)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })

  it("вихід кнопкою вдався — після кінця часу onExpire не кличеться", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { onExpire, onSignOut } = renderTimeout({
      expiresAt: new Date(start + 30_000).toISOString(),
    })
    await user.click(screen.getByRole("button", { name: "Вийти" }))
    await pass(35)
    expect(onSignOut).toHaveBeenCalledTimes(1)
    expect(onExpire).not.toHaveBeenCalled()
  })

  it("сховище недоступне — бездіяльність рахується в цій вкладці", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError")
    })
    const { onExpire } = renderTimeout({ idleMinutes: 1 })
    await pass(70)
    expect(lastActivity()).toBeLessThan(Date.now() - 60_000)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })
})
