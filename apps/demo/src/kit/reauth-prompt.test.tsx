import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  ReauthPrompt,
  useReauthPrompt,
  type ReauthProof,
} from "@/registry/erp/reauth-prompt"
import {
  isReauthCancelled,
  type AuthFormFailure,
} from "@/registry/lib/auth-failure"

/** Повторне підтвердження для свого сервера (ADR-0119): діалог, повтор дії один раз, скасування, причини відмови. */

class ReauthNeeded extends Error {}
const needsReauth = (error: unknown) => error instanceof ReauthNeeded

type Confirm = (proof: ReauthProof) => Promise<AuthFormFailure | undefined>

/** Дія «сервера»: просить підтвердження, поки його немає. */
function guardedServer() {
  let confirmed = false
  const action = vi.fn((name: string) =>
    confirmed
      ? Promise.resolve(`${name}: виконано`)
      : Promise.reject(new ReauthNeeded()),
  )
  const onConfirm = vi.fn<Confirm>((proof) => {
    const ok = "password" in proof && proof.password === "secret"
    if (ok) confirmed = true
    return Promise.resolve(ok ? undefined : { kind: "credentials" })
  })
  return { action, onConfirm }
}

function Vault({
  server,
  names = ["Пароль"],
  onSettled,
}: {
  server: ReturnType<typeof guardedServer>
  names?: string[]
  onSettled: (results: PromiseSettledResult<string>[]) => void
}) {
  const { guard, dialog } = useReauthPrompt({
    needsReauth,
    onConfirm: server.onConfirm,
  })
  return (
    <>
      <button
        type="button"
        onClick={() => {
          void Promise.allSettled(
            names.map((name) => guard(() => server.action(name))),
          ).then(onSettled)
        }}
      >
        Показати
      </button>
      {dialog}
    </>
  )
}

const field = () => screen.getByLabelText("Пароль")
const confirm = () => screen.getByRole("button", { name: /^Підтвердити$/u })
const openPrompt = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("button", { name: "Показати" }))
  return screen.findByRole("dialog", { name: "Підтвердьте, що це ви" })
}

beforeEach(() => {
  // Поле коду (input-otp) у фокусі шукає кнопку менеджера паролів поруч: у jsdom цього методу немає.
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: () => null,
  })
})
afterEach(() => {
  Reflect.deleteProperty(document, "elementFromPoint")
})

describe("useReauthPrompt", () => {
  it("хибний пароль — помилка під полем і фокус на ньому; правильний — дія повторюється один раз", async () => {
    const server = guardedServer()
    const onSettled = vi.fn()
    const user = userEvent.setup()
    render(<Vault server={server} onSettled={onSettled} />)
    await openPrompt(user)
    await user.click(confirm())
    expect(field()).toHaveAccessibleDescription("Заповніть це поле")
    expect(server.onConfirm).not.toHaveBeenCalled()

    await user.type(field(), "wrong")
    await user.click(confirm())
    await waitFor(() => {
      expect(field()).toHaveAccessibleDescription(
        "Поточний пароль не підходить",
      )
    })
    expect(field()).toHaveValue("")
    expect(field()).toHaveFocus()
    expect(server.action).toHaveBeenCalledTimes(1)

    await user.type(field(), "secret")
    expect(field()).not.toHaveAttribute("aria-invalid")
    await user.click(confirm())
    await waitFor(() => {
      expect(onSettled).toHaveBeenCalledWith([
        { status: "fulfilled", value: "Пароль: виконано" },
      ])
    })
    expect(server.action).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("дві дії одразу чекають на одне підтвердження", async () => {
    const server = guardedServer()
    const onSettled = vi.fn()
    const user = userEvent.setup()
    render(
      <Vault server={server} names={["Пошта", "Банк"]} onSettled={onSettled} />,
    )
    await openPrompt(user)
    await user.type(field(), "secret")
    await user.click(confirm())
    await waitFor(() => {
      expect(onSettled).toHaveBeenCalledWith([
        { status: "fulfilled", value: "Пошта: виконано" },
        { status: "fulfilled", value: "Банк: виконано" },
      ])
    })
    expect(server.onConfirm).toHaveBeenCalledTimes(1)
  })

  it("дія, що попросила підтвердження, поки сервер перевіряє пароль, теж дочекається й повториться", async () => {
    let answer: () => void = () => undefined
    const onConfirm = vi.fn<Confirm>(
      () =>
        new Promise((resolve) => {
          answer = () => {
            resolve(undefined)
          }
        }),
    )
    const action = vi.fn((name: string) =>
      action.mock.calls.filter(([called]) => called === name).length > 1
        ? Promise.resolve(name)
        : Promise.reject(new ReauthNeeded()),
    )
    const onDone = vi.fn()
    function Page() {
      const { guard, dialog } = useReauthPrompt({ needsReauth, onConfirm })
      const start = (name: string) => () => {
        void guard(() => action(name)).then(onDone)
      }
      return (
        <>
          <button type="button" onClick={start("перша")}>
            Перша
          </button>
          <button type="button" onClick={start("пізня")}>
            Пізня
          </button>
          {dialog}
        </>
      )
    }
    const user = userEvent.setup()
    render(<Page />)
    const late = screen.getByRole("button", { name: "Пізня" })
    await user.click(screen.getByRole("button", { name: "Перша" }))
    await user.type(await screen.findByLabelText("Пароль"), "secret{Enter}")
    expect(onConfirm).toHaveBeenCalledTimes(1)
    // Сторінка під вікном недоступна людині, але її запит, що вже йшов, відповідає саме зараз.
    await act(async () => {
      late.click()
      await Promise.resolve()
    })
    act(() => {
      answer()
    })
    await waitFor(() => {
      expect(onDone.mock.calls.flat().sort()).toEqual(["перша", "пізня"])
    })
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("«Скасувати» — дія відхилена помилкою сервера з позначкою, що скасувала людина", async () => {
    const server = guardedServer()
    const onSettled = vi.fn<(results: PromiseSettledResult<string>[]) => void>()
    const user = userEvent.setup()
    render(<Vault server={server} onSettled={onSettled} />)
    await openPrompt(user)
    await user.click(screen.getByRole("button", { name: "Скасувати" }))
    await waitFor(() => {
      expect(onSettled).toHaveBeenCalled()
    })
    const [result] = onSettled.mock.calls[0]?.[0] ?? []
    const reason: unknown =
      result?.status === "rejected" ? result.reason : undefined
    expect(reason).toBeInstanceOf(ReauthNeeded)
    expect(isReauthCancelled(reason)).toBe(true)
    expect(server.action).toHaveBeenCalledTimes(1)
  })

  it("помилка, що не просить підтвердження, діалогу не відкриває", async () => {
    const server = guardedServer()
    server.action.mockRejectedValue(new Error("boom"))
    const onSettled = vi.fn<(results: PromiseSettledResult<string>[]) => void>()
    const user = userEvent.setup()
    render(<Vault server={server} onSettled={onSettled} />)
    await user.click(screen.getByRole("button", { name: "Показати" }))
    await waitFor(() => {
      expect(onSettled).toHaveBeenCalled()
    })
    expect(onSettled.mock.calls[0]?.[0][0]?.status).toBe("rejected")
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})

describe("ReauthPrompt", () => {
  it("скасували, поки сервер перевіряє, — пізня відповідь нічого не підтверджує", async () => {
    let answer: (failure?: AuthFormFailure) => void = () => undefined
    const onConfirmed = vi.fn()
    const onCancel = vi.fn()
    const user = userEvent.setup()
    const prompt = (open: boolean) => (
      <ReauthPrompt
        open={open}
        onConfirm={() =>
          new Promise<AuthFormFailure | undefined>((resolve) => {
            answer = resolve
          })
        }
        onConfirmed={onConfirmed}
        onCancel={onCancel}
      />
    )
    const { rerender } = render(prompt(true))
    await user.type(field(), "secret")
    await user.click(confirm())
    await user.click(screen.getByRole("button", { name: "Скасувати" }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    rerender(prompt(false))
    await act(async () => {
      answer()
      await Promise.resolve()
    })
    expect(onConfirmed).not.toHaveBeenCalled()
  })

  it("lockWhileBusy: дія вже виконується — вікно не закрити ні «Скасувати», ні Escape", async () => {
    let answer: () => void = () => undefined
    const onConfirmed = vi.fn()
    const onCancel = vi.fn()
    const user = userEvent.setup()
    render(
      <ReauthPrompt
        open
        lockWhileBusy
        onConfirm={() =>
          new Promise((resolve) => {
            answer = () => {
              resolve(undefined)
            }
          })
        }
        onConfirmed={onConfirmed}
        onCancel={onCancel}
      />,
    )
    await user.type(field(), "secret{Enter}")
    expect(screen.getByRole("button", { name: "Скасувати" })).toBeDisabled()
    await user.keyboard("{Escape}")
    expect(onCancel).not.toHaveBeenCalled()
    act(() => {
      answer()
    })
    await waitFor(() => {
      expect(onConfirmed).toHaveBeenCalledTimes(1)
    })
  })

  it("код замість пароля; «Забагато спроб» із секундами — банер і відлік на кнопці", async () => {
    const onConfirm = vi.fn<Confirm>(() =>
      Promise.resolve({ kind: "rateLimited", retryAfterSeconds: 30 }),
    )
    const user = userEvent.setup()
    render(
      <ReauthPrompt
        open
        hasTotp
        onConfirm={onConfirm}
        onConfirmed={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    await user.click(screen.getByRole("button", { name: "Підтвердити кодом" }))
    await user.type(screen.getByLabelText("Код із застосунку"), "123456")
    await user.click(confirm())
    expect(onConfirm).toHaveBeenCalledWith({ code: "123456" })
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Забагато спроб. Спробуйте через 0:30",
    )
    const waiting = screen.getByRole("button", { name: /^Підтвердити$/u })
    expect(waiting).toBeDisabled()
    expect(waiting).toHaveTextContent("0:30")
  })

  it("відправка не доходить до форми, у якій діалог стоїть у дереві React", async () => {
    const outer = vi.fn((event: React.FormEvent) => {
      event.preventDefault()
    })
    const user = userEvent.setup()
    render(
      <form onSubmit={outer}>
        <ReauthPrompt
          open
          onConfirm={() => Promise.resolve(undefined)}
          onConfirmed={vi.fn()}
          onCancel={vi.fn()}
        />
      </form>,
    )
    await user.type(field(), "secret{Enter}")
    expect(outer).not.toHaveBeenCalled()
  })
})
