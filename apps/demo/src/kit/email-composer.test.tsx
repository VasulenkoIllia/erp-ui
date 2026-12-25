import { QueryClient } from "@tanstack/react-query"
import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import * as React from "react"
import { createMemoryRouter, RouterProvider } from "react-router"
import { toast } from "sonner"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import {
  EmailComposer,
  type EmailComposerProps,
} from "@/registry/erp/email-composer"
import { preloadRichTextEditor } from "@/registry/erp/rich-text-field"
import { ApiError } from "@/registry/lib/api"
import type { ErpAuthProvider, Me } from "@/registry/lib/auth"
import type { EmailInput } from "@/registry/lib/email"
import { CoreAdminContext } from "@/registry/lib/ra-core"
import { richTextFromPlain, richTextToPlain } from "@/registry/lib/rich-text"

/** Композер листа (ADR-0128): що йде на сервер, порожні місця, повтор і відмови. */
const ME = { id: "u-1", name: "Олена", permissions: [] } as unknown as Me
const TO = "maryna@zoria.example"

const variables = () => [
  {
    id: "document",
    label: "Рахунок",
    variables: [
      { key: "number", label: "Номер", value: "РФ-7" },
      { key: "contract", label: "Договір", value: "" },
    ],
  },
]

type Send = (letter: EmailInput) => Promise<unknown>
const sendMock = () => vi.fn<Send>(() => Promise.resolve())

async function setup(props: Partial<EmailComposerProps> = {}) {
  const onSend = sendMock()
  const authProvider = {
    getMe: () => Promise.resolve(ME),
    checkError: () => Promise.resolve(),
  } as unknown as ErpAuthProvider
  let change!: (next: Partial<EmailComposerProps>) => void
  function Host() {
    const [later, setLater] = React.useState<Partial<EmailComposerProps>>({})
    change = (next) => {
      act(() => {
        setLater(next)
      })
    }
    return (
      <EmailComposer
        defaultTo={[TO]}
        defaultSubject="Рахунок"
        defaultBody="Доброго дня"
        templates={false}
        variables={variables}
        onSend={onSend}
        {...props}
        {...later}
      />
    )
  }
  const router = createMemoryRouter([{ path: "/", element: <Host /> }])
  render(
    <CoreAdminContext
      authProvider={authProvider}
      queryClient={new QueryClient()}
    >
      <RouterProvider router={router} />
    </CoreAdminContext>,
  )
  const body = await screen.findByRole("textbox", { name: "Текст листа" })
  await waitFor(() => {
    expect(body).toHaveAttribute("contenteditable", "true")
  })
  return { user: userEvent.setup(), onSend, body, change }
}

/** Поки список адрес відкрито, решта сторінки прихована від скрінрідера, але не від миші. */
const submit = () =>
  screen.getByRole("button", { name: "Надіслати", hidden: true })
const subject = () => screen.getByRole("textbox", { name: "Тема" })
const letterOf = (onSend: ReturnType<typeof sendMock>, call = 0) => {
  const letter = onSend.mock.calls[call]?.[0]
  if (!letter) throw new Error("letter was not sent")
  return letter
}

beforeAll(preloadRichTextEditor, 30_000)
beforeAll(() => {
  const noRect = () =>
    ({ left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }) as DOMRect
  Object.assign(Range.prototype, {
    getClientRects: () => [],
    getBoundingClientRect: noRect,
  })
  Object.assign(Element.prototype, { getClientRects: () => [] })
  Object.assign(Document.prototype, { elementFromPoint: () => null })
})
beforeEach(() => {
  toast.dismiss()
})

/**
 * react-hook-form ставить фокус у поле з помилкою ще раз, уже таймером, а редактор робить це наступним кадром:
 * набране раніше пішло б у текст листа.
 */
const settledFocus = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve))
    for (let frame = 0; frame < 2; frame += 1)
      await new Promise((resolve) => requestAnimationFrame(resolve))
  })

describe("надсилання", () => {
  it("лист із підписом, мовою й ключем; після успіху форма порожня, друге натискання листа не шле", async () => {
    const onSent = vi.fn()
    const { user, onSend } = await setup({
      language: "en",
      signature: "Олена",
      onSent,
    })
    await user.clear(subject())
    await user.type(subject(), "  Акт  ")
    await user.click(submit())
    await waitFor(() => {
      expect(onSent).toHaveBeenCalledOnce()
    })
    const { requestId, body, ...letter } = letterOf(onSend)
    expect(requestId).not.toBe("")
    expect(letter).toEqual({
      to: [TO],
      cc: [],
      bcc: [],
      subject: "Акт",
      language: "en",
    })
    expect(richTextToPlain(body)).toBe("Доброго дня\nОлена")
    // Порожні поля — ще не помилки: їх показує лише нове натискання.
    expect(subject()).toHaveValue("")
    expect(screen.queryByText("Напишіть текст листа")).toBeNull()
    expect(screen.queryByText("Вкажіть тему листа")).toBeNull()
    await user.click(submit())
    expect(await screen.findByText("Вкажіть хоча б одну адресу")).toBeVisible()
    expect(onSend).toHaveBeenCalledOnce()
  })

  it("Enter у темі переходить до тексту, а не надсилає лист", async () => {
    const { user, onSend, body } = await setup()
    await user.type(subject(), "{Enter}")
    await waitFor(() => {
      expect(body).toHaveFocus()
    })
    expect(onSend).not.toHaveBeenCalled()
  })

  it("вигляд компанії прийшов пізніше: відкрита копія й написане лишаються", async () => {
    const { user, change } = await setup()
    await user.click(screen.getByRole("button", { name: "Копія" }))
    await user.keyboard("cc@zoria.example,")
    change({ brand: { companyName: "Зоряна логістика" } })
    expect(await screen.findByRole("tab", { name: "Перегляд" })).toBeVisible()
    expect(screen.getByRole("combobox", { name: "Копія" })).toBeVisible()
    expect(screen.getByText("cc@zoria.example")).toBeVisible()
  })

  it("збій: причина видна, повтор іде з тим самим ключем, змінений лист — з новим", async () => {
    const onSend = sendMock()
    const failure = new ApiError(500, { code: "server", message: "Boom" })
    onSend.mockRejectedValue(failure)
    const { user } = await setup({ onSend })
    await user.click(submit())
    expect(await screen.findByRole("alert")).toBeVisible()
    await user.click(submit())
    await waitFor(() => {
      expect(onSend).toHaveBeenCalledTimes(2)
    })
    await waitFor(() => {
      expect(submit()).toBeEnabled()
    })
    await user.type(subject(), "!")
    await user.click(submit())
    await waitFor(() => {
      expect(onSend).toHaveBeenCalledTimes(3)
    })
    const ids = [0, 1, 2].map((call) => letterOf(onSend, call).requestId)
    expect(ids[1]).toBe(ids[0])
    expect(ids[2]).not.toBe(ids[0])
    expect(subject()).toHaveValue("Рахунок!")
  })

  it("сервер назвав поле: помилка біля нього, фокус там", async () => {
    const onSend = sendMock()
    onSend.mockRejectedValue(
      new ApiError(422, {
        code: "validation",
        message: "Validation",
        fieldErrors: { "to.0": "invalid" },
      }),
    )
    const { user } = await setup({ onSend })
    await user.click(submit())
    const to = screen.getByRole("combobox", { name: "Кому" })
    await waitFor(() => {
      expect(to).toHaveAttribute("aria-invalid", "true")
    })
    expect(to).toHaveFocus()
  })

  it("помилка сервера біля тексту лишається, коли змінні прийшли наново", async () => {
    const onSend = sendMock()
    onSend.mockRejectedValue(
      new ApiError(422, {
        code: "validation",
        message: "Validation",
        fieldErrors: { body: "invalid" },
      }),
    )
    const { user, body, change } = await setup({ onSend, signature: "Олена" })
    await user.click(submit())
    await waitFor(() => {
      expect(body).toHaveAttribute("aria-invalid", "true")
    })
    change({ variables: () => variables() })
    await settledFocus()
    expect(body).toHaveAttribute("aria-invalid", "true")
  })

  it("поки лист летить, друге натискання другого листа не шле", async () => {
    let accept!: () => void
    const onSend = sendMock()
    onSend.mockReturnValue(
      new Promise<void>((resolve) => {
        accept = resolve
      }),
    )
    const { user } = await setup({ onSend })
    await user.click(submit())
    await user.click(submit())
    expect(onSend).toHaveBeenCalledOnce()
    act(() => {
      accept()
    })
    await waitFor(() => {
      expect(submit()).not.toHaveAttribute("aria-disabled", "true")
    })
  })

  it("немає права: кнопка неактивна з причиною, лист не йде", async () => {
    const { user, onSend } = await setup({ deniedReason: "Немає права" })
    await user.click(submit())
    expect(onSend).not.toHaveBeenCalled()
    expect(submit()).toHaveAttribute("aria-disabled", "true")
  })
})

describe("порожні місця", () => {
  it("мітка в темі й тексті: лист не йде, значення підставляється в обидва", async () => {
    const { user, onSend, body } = await setup({
      defaultSubject: "За договором {contract}",
      defaultBody: richTextFromPlain("Договір {contract}, {typo}"),
    })
    const blanks = screen.getByRole("region", {
      name: "Порожні місця в листі",
    })
    expect(within(blanks).getByText(/Невідома змінна \{typo\}/)).toBeVisible()
    await user.click(submit())
    expect(
      await screen.findByText("Заповніть 2 порожні місця або приберіть їх"),
    ).toBeVisible()
    expect(onSend).not.toHaveBeenCalled()

    await user.type(
      within(blanks).getByRole("textbox", { name: "Договір" }),
      "Д-17",
    )
    await user.click(
      within(blanks).getByRole("button", { name: "Підставити: Договір" }),
    )
    expect(subject()).toHaveValue("За договором Д-17")
    await waitFor(() => {
      expect(body).toHaveTextContent("Договір Д-17, {typo}")
    })
    await user.click(submit())
    expect(onSend).not.toHaveBeenCalled()
  })

  it("мітка в підписі теж зупиняє лист, а вписане значення стає в підпис", async () => {
    const { user, onSend } = await setup({
      signature: "Рахунок {number}, договір {contract}",
    })
    await user.click(submit())
    const error = await screen.findByText(/порожнє місце або приберіть його/)
    expect(error).toBeVisible()
    expect(onSend).not.toHaveBeenCalled()
    await settledFocus()
    await user.type(
      screen.getByRole("textbox", { name: "Договір" }),
      "Д-17{Enter}",
    )
    await waitFor(() => {
      expect(error).not.toBeInTheDocument()
    })
    await user.click(submit())
    await waitFor(() => {
      expect(onSend).toHaveBeenCalledOnce()
    })
    expect(richTextToPlain(letterOf(onSend).body)).toContain(
      "Рахунок РФ-7, договір Д-17",
    )
  })
})

describe("вставлене", () => {
  it("змінна без курсора в тексті стає в кінець, заповнена раз — зі значенням", async () => {
    const { user, body } = await setup({ defaultBody: "Договір {contract}, №" })
    await user.type(
      screen.getByRole("textbox", { name: "Договір" }),
      "Д-17{Enter}",
    )
    const insert = async (name: RegExp) => {
      await user.click(
        screen.getByRole("combobox", { name: "Вставити змінну" }),
      )
      await user.click(await screen.findByRole("option", { name }))
    }
    await insert(/Договір/)
    await waitFor(() => {
      expect(body).toHaveTextContent("Договір Д-17, №Д-17")
    })
  })
})

describe("отримувачі", () => {
  const field = () => screen.getByRole("combobox", { name: "Кому" })

  it.each([
    ["кома", "olena@zoria.example,{Enter}"],
    ["Enter", "olena@zoria.example{Enter}{Enter}"],
    ["та сама адреса ще раз і кома", `${TO},{Enter}`],
    ["та сама адреса ще раз і Enter", `${TO}{Enter}{Enter}`],
    ["ім'я з адресою", "Олена <olena@zoria.example>,{Enter}"],
    ["закритий Escape список", "olena@zoria.example{Escape},{Enter}"],
  ])("%s: наступний Enter нікого зі списку не додає", async (_name, keys) => {
    const { user, onSend } = await setup({
      contacts: [{ email: "boss@zoria.example", name: "Директор" }],
    })
    await user.type(field(), keys)
    expect(field()).toHaveAttribute("aria-expanded", "false")
    await user.click(submit())
    await waitFor(() => {
      expect(onSend).toHaveBeenCalledOnce()
    })
    expect(letterOf(onSend).to).toEqual(
      keys.includes(TO) ? [TO] : [TO, "olena@zoria.example"],
    )
  })

  it("вставлене стає замість виділеного, прибрану адресу чує скрінрідер", async () => {
    const { user } = await setup({ defaultTo: [] })
    await user.type(field(), "wrong@zo")
    const input = field() as HTMLInputElement
    input.setSelectionRange(0, input.value.length)
    await user.paste("olena@zoria.example")
    expect(input).toHaveValue("")
    expect(screen.getByText("olena@zoria.example")).toBeVisible()
    await user.keyboard("{Backspace}")
    expect(
      await screen.findByText("Прибрано: olena@zoria.example"),
    ).toBeInTheDocument()
  })

  it("адреса з картки з помилкою лишається в полі, а не йде з листом", async () => {
    const { user, onSend } = await setup({ defaultTo: ["", "olena@"] })
    expect(field()).toHaveValue("olena@")
    await user.click(submit())
    expect(await screen.findByText("Перевірте адресу: olena@")).toBeVisible()
    expect(onSend).not.toHaveBeenCalled()
  })

  it("недописана адреса йде з листом, хибна — помилка", async () => {
    const { user, onSend } = await setup({ defaultTo: [] })
    const to = screen.getByRole("combobox", { name: "Кому" })
    await user.click(submit())
    expect(await screen.findByText("Вкажіть хоча б одну адресу")).toBeVisible()
    await user.type(to, "olena@")
    await user.click(submit())
    expect(await screen.findByText("Перевірте адресу: olena@")).toBeVisible()
    expect(onSend).not.toHaveBeenCalled()
    await user.type(to, "zoria.example")
    await user.click(submit())
    await waitFor(() => {
      expect(onSend).toHaveBeenCalledOnce()
    })
    expect(letterOf(onSend).to).toEqual(["olena@zoria.example"])
  })
})
