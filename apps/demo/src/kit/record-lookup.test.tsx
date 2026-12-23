import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  RecordLookup,
  type RecordLookupProps,
} from "@/registry/erp/record-lookup"
import type { RecordSource } from "@/registry/lib/record-source"

/** Вибір запису для свого сервера (ADR-0120): довідник проекту, без ra-core і бібліотеки даних. */

interface Client {
  id: number
  name: string
}
const CLIENTS: Client[] = Array.from({ length: 30 }, (_, index) => ({
  id: index + 1,
  name: index === 0 ? "ТОВ «Ромашка»" : `ФОП Клієнт ${String(index + 1)}`,
}))

const search = vi.fn<RecordSource<Client>["search"]>()
const load = vi.fn<RecordSource<Client>["load"]>()
const label = (client: Client) => client.name

beforeEach(() => {
  search.mockReset().mockImplementation((query, { limit }) => {
    const found = CLIENTS.filter(({ name }) => name.includes(query))
    return Promise.resolve({
      records: found.slice(0, limit),
      total: found.length,
    })
  })
  load
    .mockReset()
    .mockImplementation((ids) =>
      Promise.resolve(CLIENTS.filter(({ id }) => ids.includes(String(id)))),
    )
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches: query.includes("min-width"),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as unknown as MediaQueryList,
  )
})
afterEach(() => {
  vi.restoreAllMocks()
})

function renderLookup({
  initial = null,
  ...props
}: Partial<RecordLookupProps<Client>> & { initial?: number | null } = {}) {
  const onValueChange = vi.fn()
  function Field() {
    const [value, setValue] = useState<number | null>(initial)
    return (
      <>
        <label htmlFor="client">Клієнт</label>
        <RecordLookup<Client>
          id="client"
          // Опис у рендері: запити не мають повторюватись на кожен рендер.
          source={{ search, load, label }}
          label="Клієнт"
          value={value}
          onValueChange={(id, record) => {
            onValueChange(id, record)
            setValue(id)
          }}
          {...props}
        />
      </>
    )
  }
  render(<Field />)
  return { onValueChange, field: screen.getByLabelText("Клієнт") }
}
const searchBox = () => screen.findByRole("combobox", { name: "Пошук: Клієнт" })

describe("RecordLookup", () => {
  it("відкриття — перші записи одним запитом; пошук — із паузою; `id` лишається числом", async () => {
    const user = userEvent.setup()
    const { onValueChange, field } = renderLookup()
    expect(search).not.toHaveBeenCalled()
    await user.click(field)
    expect(
      await screen.findByText("Показано 20 з 30. Уточніть пошук."),
    ).toBeInTheDocument()
    expect(search).toHaveBeenCalledTimes(1)
    expect(search).toHaveBeenLastCalledWith(
      "",
      expect.objectContaining({ limit: 20 }),
    )
    await user.type(await searchBox(), " Ромашка ")
    await waitFor(() => {
      expect(screen.getAllByRole("option")).toHaveLength(1)
    })
    await user.click(screen.getByRole("option", { name: /Ромашка/ }))
    expect(search).toHaveBeenCalledTimes(2)
    expect(search).toHaveBeenLastCalledWith("Ромашка", expect.anything())
    expect(onValueChange).toHaveBeenCalledWith(1, CLIENTS[0])
    expect(field).toHaveTextContent("ТОВ «Ромашка»")
    // Щойно вибраний запис відомий: по назву на сервер не ходимо.
    expect(load).not.toHaveBeenCalled()
  })

  it("новий текст скасовує попередній запит, а його запізніла відповідь варіантів не міняє", async () => {
    const user = userEvent.setup()
    const { field } = renderLookup()
    let answerFirst: (page: { records: Client[] }) => void = () => undefined
    search.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answerFirst = resolve
        }),
    )
    await user.click(field)
    await user.type(await searchBox(), "Ромашка")
    expect(await screen.findAllByRole("option")).toHaveLength(1)
    expect(search.mock.calls[0]?.[1].signal.aborted).toBe(true)
    answerFirst({ records: CLIENTS })
    await waitFor(() => {
      expect(screen.getAllByRole("option")).toHaveLength(1)
    })
  })

  it("Enter до відповіді нічого не вибирає і не створює", async () => {
    const user = userEvent.setup()
    const onCreate = vi.fn()
    const { onValueChange, field } = renderLookup({ create: { onCreate } })
    await user.click(field)
    await screen.findByText(/^Показано 20/)
    await user.type(await searchBox(), "Ромашка{Enter}")
    expect(onValueChange).not.toHaveBeenCalled()
    expect(onCreate).not.toHaveBeenCalled()
  })

  it("кожне відкриття питає сервер знову", async () => {
    const user = userEvent.setup()
    const { field } = renderLookup()
    await user.click(field)
    await screen.findByText(/^Показано 20/)
    await user.keyboard("{Escape}")
    await user.click(field)
    await screen.findByText(/^Показано 20/)
    expect(search).toHaveBeenCalledTimes(2)
  })

  it("«Створити «…»» — з текстом пошуку; з `deniedReason` — неактивне з причиною", async () => {
    const user = userEvent.setup()
    const onCreate = vi.fn()
    const { field } = renderLookup({ create: { onCreate } })
    await user.click(field)
    await user.type(await searchBox(), "Нова фірма")
    await screen.findByText("За «Нова фірма» нічого не знайдено")
    await user.click(
      screen.getByRole("option", { name: "Створити «Нова фірма»" }),
    )
    expect(onCreate).toHaveBeenCalledWith("Нова фірма")
    cleanup()

    const denied = renderLookup({
      create: { onCreate, deniedReason: "Лише менеджер" },
    })
    await user.click(denied.field)
    const option = await screen.findByRole("option", {
      name: /Створити новий/,
    })
    expect(option).toHaveAttribute("aria-disabled", "true")
    expect(option).toHaveTextContent("Лише менеджер")
  })

  it("збій — причина й повтор; збій мережі — «Немає з'єднання»", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined)
    const user = userEvent.setup()
    search.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    search.mockImplementationOnce(() => {
      throw new Error("HTTP 500")
    })
    const { field } = renderLookup()
    await user.click(field)
    expect(
      await screen.findByText("Немає з'єднання з сервером"),
    ).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Спробувати ще" }))
    expect(
      await screen.findByText("Не вдалося завантажити варіанти"),
    ).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Спробувати ще" }))
    expect(await screen.findByText(/^Показано 20/)).toBeInTheDocument()
    expect(consoleError).toHaveBeenCalledTimes(2)
    expect(consoleError).toHaveBeenLastCalledWith(
      "erp-ui: record search failed",
      expect.stringContaining("HTTP 500"),
    )
  })

  it.each([
    ["{ data } замість { records }", { data: CLIENTS, total: 30 }],
    ["масив замість сторінки", CLIENTS],
    ["порожнє тіло", null],
  ])(
    "відповідь не тієї форми (%s) — збій із повтором, а не «нічого не знайдено»",
    async (_, answer) => {
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined)
      const user = userEvent.setup()
      search.mockResolvedValueOnce(answer as never)
      const { field } = renderLookup({ create: { onCreate: vi.fn() } })
      await user.click(field)
      expect(
        await screen.findByText("Не вдалося завантажити варіанти"),
      ).toBeInTheDocument()
      expect(consoleError).toHaveBeenCalledWith(
        "erp-ui: record search failed",
        expect.stringContaining("{ records: [...] }"),
      )
      await user.click(screen.getByRole("button", { name: "Спробувати ще" }))
      expect(await screen.findByText(/^Показано 20/)).toBeInTheDocument()
    },
  )
})

describe("RecordLookup: назва значення", () => {
  it("за `id` — один запит; переданий `record` — без запиту", async () => {
    const { field } = renderLookup({ initial: 1 })
    expect(field).toHaveTextContent("Завантаження…")
    await waitFor(() => {
      expect(field).toHaveTextContent("ТОВ «Ромашка»")
    })
    expect(load).toHaveBeenCalledTimes(1)
    expect(load).toHaveBeenCalledWith(["1"], expect.anything())
    cleanup()
    load.mockClear()

    const known = renderLookup({ initial: 1, record: CLIENTS[0] })
    expect(known.field).toHaveTextContent("ТОВ «Ромашка»")
    expect(load).not.toHaveBeenCalled()
  })

  it("видалений запис — «Запис не знайдено», збій — «Не вдалося завантажити запис»", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    const { field } = renderLookup({ initial: 999 })
    await waitFor(() => {
      expect(field).toHaveTextContent("Запис не знайдено")
    })
    cleanup()
    load.mockRejectedValueOnce(new Error("HTTP 500"))
    const failed = renderLookup({ initial: 1 })
    await waitFor(() => {
      expect(failed.field).toHaveTextContent("Не вдалося завантажити запис")
    })
  })

  it("після збою назву питаємо знову: список відкрили чи з'єднання повернулось", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    load.mockResolvedValueOnce({ records: CLIENTS } as never)
    load.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    const user = userEvent.setup()
    const { field } = renderLookup({ initial: 1 })
    await waitFor(() => {
      expect(field).toHaveTextContent("Не вдалося завантажити запис")
    })
    await user.click(field)
    await waitFor(() => {
      expect(load).toHaveBeenCalledTimes(2)
    })
    await waitFor(() => {
      expect(field).toHaveTextContent("Не вдалося завантажити запис")
    })
    window.dispatchEvent(new Event("online"))
    await waitFor(() => {
      expect(field).toHaveTextContent("ТОВ «Ромашка»")
    })
    // Успішну назву повторне відкриття вже не перечитує.
    await user.keyboard("{Escape}")
    await user.click(field)
    await searchBox()
    expect(load).toHaveBeenCalledTimes(3)
  })

  it("без `id` поле, також лише для читання, має назву з `label`", async () => {
    render(
      <>
        <RecordLookup
          source={{ search, load, label }}
          label="Клієнт"
          value={null}
          onValueChange={vi.fn()}
        />
        <RecordLookup
          source={{ search, load, label }}
          label="Платник"
          value={1}
          onValueChange={vi.fn()}
          readOnly
        />
      </>,
    )
    expect(screen.getByRole("combobox", { name: "Клієнт" })).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByRole("textbox", { name: "Платник" })).toHaveValue(
        "ТОВ «Ромашка»",
      )
    })
  })

  it("«Очистити» — `null`, фокус на полі; порожній рядок — без значення й запиту", async () => {
    const user = userEvent.setup()
    const { onValueChange, field } = renderLookup({
      initial: 1,
      clearable: true,
    })
    await user.click(screen.getByRole("button", { name: "Очистити: Клієнт" }))
    expect(onValueChange).toHaveBeenLastCalledWith(null, null)
    expect(field).toHaveFocus()
    cleanup()
    load.mockClear()
    renderLookup({ value: "" as unknown as number })
    expect(screen.getByLabelText("Клієнт")).toHaveTextContent("Виберіть…")
    expect(load).not.toHaveBeenCalled()
  })
})
