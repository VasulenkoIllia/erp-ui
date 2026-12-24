import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast, Toaster } from "sonner"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "@/registry/erp/data-table"
import {
  useSelectionAction,
  type SelectionActionOptions,
} from "@/registry/erp/selection-action"
import { useRowSelection } from "@/registry/hooks/use-row-selection"
import { markReauthCancelled } from "@/registry/lib/auth-failure"
import { selectionScopeKey } from "@/registry/lib/row-selection"

/** Масова дія для свого сервера (ADR-0120): підтвердження, підсумок із «Подробиці», відмови, фокус. */

const ROWS = [
  { id: 1, number: "Р-1" },
  { id: 2, number: "Р-2" },
  { id: 3, number: "Р-3" },
]
type Run = SelectionActionOptions["onRun"]
const onRun = vi.fn<Run>()

function Invoices({
  total = ROWS.length,
  ...options
}: Partial<SelectionActionOptions> & { total?: number }) {
  const filter = { status: "sent" }
  const selection = useRowSelection([filter])
  const pay = useSelectionAction({
    selection,
    filter,
    label: "Оплачено",
    texts: {
      title: (_, value) => `Позначити ${value}?`,
      description: "Клієнти побачать оплату.",
      confirm: (_, value) => `Позначити ${value}`,
    },
    onRun,
    ...options,
  })
  return (
    <>
      <DataTable
        label="Рахунки"
        columns={[{ id: "number", header: "Номер", cell: (row) => row.number }]}
        rows={ROWS}
        getRowId={(row) => String(row.id)}
        pagination={{
          page: 1,
          perPage: ROWS.length,
          total,
          onPageChange: vi.fn(),
        }}
        selection={selection}
        rowLabel={(row) => row.number}
        bulkActions={pay.button}
      />
      {pay.dialog}
      <Toaster />
    </>
  )
}

const button = (name: string) => screen.getByRole("button", { name })
const openDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(
    screen.getByRole("checkbox", { name: "Вибрати рядки на сторінці" }),
  )
  await user.click(button("Оплачено"))
  return screen.findByRole("alertdialog")
}
const closed = () =>
  waitFor(() => {
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

// jsdom не має захоплення вказівника, яке sonner бере на натиск у сповіщенні.
Object.assign(HTMLElement.prototype, { setPointerCapture: () => undefined })

beforeEach(() => {
  toast.dismiss()
  onRun.mockReset().mockResolvedValue({ succeeded: 3 })
})
// Таймер sonner переживає jsdom: дочекатися його до кінця файла.
afterAll(async () => {
  toast.dismiss()
  await new Promise((resolve) => {
    setTimeout(resolve, 300)
  })
})

describe("useSelectionAction", () => {
  it("успіх: вибрані `id`, підсумок, вибір знято, фокус — у таблиці", async () => {
    const user = userEvent.setup()
    render(<Invoices />)
    const dialog = await openDialog(user)
    expect(dialog).toHaveAccessibleName("Позначити 3?")
    await user.click(
      within(dialog).getByRole("button", { name: "Позначити 3" }),
    )
    await closed()
    expect(onRun).toHaveBeenCalledExactlyOnceWith(
      { ids: ["1", "2", "3"] },
      undefined,
    )
    expect(await screen.findByText("Готово: 3")).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Подробиці" }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Зняти вибір" }),
    ).not.toBeInTheDocument()
    await waitFor(() => {
      expect(
        document.activeElement?.closest('[data-slot="data-table"]'),
      ).not.toBeNull()
    })
  })

  it("«усі за фільтром» — фільтр списку, а не `id`", async () => {
    const user = userEvent.setup()
    render(<Invoices total={250} />)
    await user.click(
      screen.getByRole("checkbox", { name: "Вибрати рядки на сторінці" }),
    )
    await user.click(button("Вибрати всі 250"))
    await user.click(screen.getByRole("checkbox", { name: "Вибрати Р-2" }))
    await user.click(button("Оплачено"))
    await user.click(
      await screen.findByRole("button", { name: "Позначити 249" }),
    )
    await closed()
    expect(onRun.mock.calls[0]?.[0]).toEqual({
      filter: { status: "sent" },
      exclude: ["2"],
    })
  })

  it("частина не змінилась: числа й «Подробиці» з причинами, однакова причина — одна група", async () => {
    onRun.mockResolvedValue({
      succeeded: 1,
      failures: [
        { reason: "Вже оплачено", items: [{ id: 2, title: "Р-2" }] },
        { reason: "Вже оплачено", items: [{ id: 3, title: "Р-3" }] },
        { reason: "Чернетка", items: [{ id: 7 }], count: 5 },
        { reason: "Порожня група", items: [] },
      ],
    })
    const user = userEvent.setup()
    render(<Invoices />)
    const dialog = await openDialog(user)
    await user.click(
      within(dialog).getByRole("button", { name: "Позначити 3" }),
    )
    expect(
      await screen.findByText("Готово 1 з 8, не вдалося: 7"),
    ).toBeInTheDocument()
    await user.click(button("Подробиці"))
    const details = await screen.findByRole("dialog", { name: "Не вдалося: 7" })
    expect(details).toHaveTextContent("Оплачено. Цих записів дія не змінила.")
    const groups = within(details).getAllByRole("listitem")
    expect(groups.map((group) => group.textContent)).toEqual([
      "Вже оплачено: 2Р-2, Р-3",
      "Чернетка: 57 і ще 4",
    ])
  })

  it("сервер без причин: лише числа; свій текст підсумку", async () => {
    onRun.mockResolvedValue({ succeeded: 1, failed: 2 })
    const user = userEvent.setup()
    const { rerender } = render(<Invoices />)
    const first = await openDialog(user)
    await user.click(within(first).getByRole("button", { name: "Позначити 3" }))
    expect(
      await screen.findByText("Готово 1 з 3, не вдалося: 2"),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Подробиці" }),
    ).not.toBeInTheDocument()
    await closed()

    rerender(
      <Invoices
        texts={{
          title: () => "Позначити?",
          description: "",
          confirm: () => "Так, позначити",
          summary: (done, failed) =>
            `Оплачено ${String(done)}, ні ${String(failed)}`,
        }}
      />,
    )
    const second = await openDialog(user)
    await user.click(
      within(second).getByRole("button", { name: "Так, позначити" }),
    )
    expect(await screen.findByText("Оплачено 1, ні 2")).toBeInTheDocument()
  })

  it.each<[string, () => ReturnType<Run>, string | null]>([
    [
      "збій мережі",
      () => Promise.reject(new TypeError("Failed to fetch")),
      "Не вдалося виконати: Немає з'єднання з сервером",
    ],
    [
      "помилка сервера",
      () => Promise.resolve({ kind: "server" }),
      "Не вдалося виконати: Помилка сервера. Спробуйте ще раз",
    ],
    [
      "текст проекту",
      () => Promise.resolve({ kind: "message", message: "Місяць закрито" }),
      "Не вдалося виконати: Місяць закрито",
    ],
    [
      "поля з текстом у відповіді немає",
      () =>
        Promise.resolve({
          kind: "message",
          message: undefined as unknown as string,
        }),
      "Не вдалося виконати: Помилка сервера. Спробуйте ще раз",
    ],
    [
      "«Скасувати» в повторному підтвердженні",
      () => {
        const error = new Error("reauth")
        markReauthCancelled(error)
        return Promise.reject(error)
      },
      null,
    ],
  ])("%s: вікно й вибір лишаються", async (_, answer, text) => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined)
    onRun.mockImplementation(answer)
    const user = userEvent.setup()
    render(<Invoices />)
    const dialog = await openDialog(user)
    const confirm = within(dialog).getByRole("button", { name: "Позначити 3" })
    await user.click(confirm)
    if (text) expect(await screen.findByText(text)).toBeInTheDocument()
    await waitFor(() => {
      expect(confirm).not.toHaveAttribute("aria-busy", "true")
    })
    expect(dialog).toBeInTheDocument()
    if (!text)
      expect(screen.queryByText(/Не вдалося виконати/)).not.toBeInTheDocument()
    consoleError.mockRestore()
  })

  it("підсумок, як його віддають сервери: числа рядками, порожні списки `null`, своє поле `kind`", async () => {
    onRun.mockResolvedValue({
      kind: "bulk",
      succeeded: "10",
      failed: "2",
      failures: null,
    } as never)
    const user = userEvent.setup()
    render(<Invoices />)
    const dialog = await openDialog(user)
    await user.click(
      within(dialog).getByRole("button", { name: "Позначити 3" }),
    )
    expect(
      await screen.findByText("Готово 10 з 12, не вдалося: 2"),
    ).toBeInTheDocument()
    await closed()
  })

  it.each([
    ["порожнє тіло", undefined],
    ["тіло помилки", { error: "internal" }],
    ["невдачі списком у `failed`", { succeeded: 1, failed: [{ id: 3 }] }],
    ["невдачі об'єктом", { succeeded: 1, failures: { paid: [3] } }],
    ["порожня невдача", { succeeded: 1, failures: [null] }],
    ["кількість списком", { succeeded: [17] }],
  ])(
    "відповідь, з якої підсумку не прочитати (%s), — прохання перевірити список, а не «Готово»",
    async (_, answer) => {
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined)
      onRun.mockResolvedValue(answer as never)
      const user = userEvent.setup()
      render(<Invoices />)
      const dialog = await openDialog(user)
      await user.click(
        within(dialog).getByRole("button", { name: "Позначити 3" }),
      )
      expect(
        await screen.findByText(
          "Сервер не повідомив, скільки записів змінено. Перевірте список.",
        ),
      ).toBeInTheDocument()
      await closed()
      expect(screen.queryByText(/^Готово/)).not.toBeInTheDocument()
      expect(consoleError).toHaveBeenCalledWith(
        "erp-ui: bulk action answer is not { succeeded, failed?, failures? }",
      )
      consoleError.mockRestore()
    },
  )

  it("обов'язкова причина: порожня — помилка під полем, запит не йде", async () => {
    const user = userEvent.setup()
    render(<Invoices reason="required" />)
    const dialog = await openDialog(user)
    const confirm = within(dialog).getByRole("button", { name: "Позначити 3" })
    await user.click(confirm)
    const field = within(dialog).getByRole("textbox")
    expect(field).toHaveAttribute("aria-invalid", "true")
    expect(onRun).not.toHaveBeenCalled()
    await user.type(field, "  Оплата готівкою ")
    await user.click(confirm)
    await closed()
    expect(onRun).toHaveBeenCalledWith(expect.anything(), "Оплата готівкою")
  })

  it("без права — кнопка неактивна з причиною", async () => {
    const user = userEvent.setup()
    render(<Invoices deniedReason="Лише бухгалтер" />)
    await user.click(
      screen.getByRole("checkbox", { name: "Вибрати рядки на сторінці" }),
    )
    const denied = button("Оплачено")
    expect(denied).toHaveAttribute("aria-disabled", "true")
    expect(denied).toHaveAccessibleDescription("Лише бухгалтер")
    await user.click(denied)
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })
})

describe("selectionScopeKey", () => {
  it("порядок ключів фільтра не важливий, порядок і значення — так", () => {
    const key = selectionScopeKey([{ b: 1, a: { d: 1, c: [2, 1] } }, null])
    expect(key).toBe(
      selectionScopeKey([{ a: { c: [2, 1], d: 1 }, b: 1 }, null]),
    )
    expect(key).not.toBe(
      selectionScopeKey([{ a: { c: [1, 2], d: 1 }, b: 1 }, null]),
    )
    expect(selectionScopeKey([{ q: undefined }])).toBe(selectionScopeKey([{}]))
  })
})
