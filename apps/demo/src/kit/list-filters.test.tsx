import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  ListFilters,
  type ListFilterDefinition,
} from "@/registry/erp/list-filters"
import {
  activeFilters,
  MAX_RECORD_VALUES,
  normalizeFilter,
  readFilter,
} from "@/registry/lib/filters"
import type { ListFilter } from "@/registry/lib/list-state"
import type { RecordSource } from "@/registry/lib/record-source"

/** Панель фільтрів для свого сервера (ADR-0120): фільтр за записом довідника проекту (`lookup`). */

interface Client {
  id: number
  name: string
}
const CLIENTS: Client[] = [
  { id: 1, name: "ТОВ «Ромашка»" },
  { id: 2, name: "ФОП Коваленко" },
]
const load = vi.fn<RecordSource<Client>["load"]>()
const clients: RecordSource<Client> = {
  search: (query) =>
    Promise.resolve({
      records: CLIENTS.filter(({ name }) => name.includes(query)),
    }),
  load,
  label: (client) => client.name,
}
const CLIENT: ListFilterDefinition = {
  kind: "lookup",
  id: "client",
  field: "client",
  label: "Клієнт",
  source: clients,
}
const FILTERS: ListFilterDefinition[] = [
  CLIENT,
  { kind: "date-range", id: "date", field: "date", label: "Дата" },
]

function Harness({ initial = {} }: { initial?: ListFilter }) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <ListFilters filters={FILTERS} value={value} onValueChange={setValue} />
      <output>{JSON.stringify(value)}</output>
    </>
  )
}
const chips = () => screen.getByRole("list", { name: "Активні фільтри" })
const shownValue = () =>
  JSON.parse(document.querySelector("output")?.textContent ?? "") as ListFilter

beforeEach(() => {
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

describe("ListFilters: запис довідника проекту", () => {
  it("пошук у панелі, «Застосувати» — `id` у фільтрі, чип із назвою; «Прибрати» — порожньо", async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole("button", { name: "Фільтри" }))
    const panel = await screen.findByRole("dialog")
    await user.click(await within(panel).findByLabelText("Клієнт"))
    await user.click(
      await screen.findByRole("option", { name: "ФОП Коваленко" }),
    )
    expect(shownValue()).toEqual({})
    await user.click(screen.getByRole("button", { name: "Застосувати" }))
    expect(shownValue()).toEqual({ client: ["2"] })
    await waitFor(() => {
      expect(chips()).toHaveTextContent("Клієнт: ФОП Коваленко")
    })
    await user.click(
      screen.getByRole("button", { name: "Прибрати фільтр «Клієнт»" }),
    )
    expect(shownValue()).toEqual({})
  })

  it("кілька `id` з адреси — назви одним запитом; видаленого немає — «Запис не знайдено»", async () => {
    render(<Harness initial={{ client: ["1", "2", "99"] }} />)
    expect(chips()).toHaveTextContent("Завантаження…")
    await waitFor(() => {
      expect(chips()).toHaveTextContent(
        "Клієнт: ТОВ «Ромашка», ФОП Коваленко, Запис не знайдено",
      )
    })
    expect(load).toHaveBeenCalledExactlyOnceWith(
      ["1", "2", "99"],
      expect.anything(),
    )
  })

  it("довідник не відповів — причина в чипі, фільтр діє", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    load.mockRejectedValue(new Error("HTTP 500"))
    render(<Harness initial={{ client: "1" }} />)
    await waitFor(() => {
      expect(chips()).toHaveTextContent("Не вдалося завантажити запис")
    })
    expect(shownValue()).toEqual({ client: "1" })
  })
})

describe("lib/filters: вид `lookup`", () => {
  it("читає `id` з адреси без повторів і понад межу не бере", () => {
    expect(readFilter(CLIENT, { client: ["1", "1", ""] })).toEqual({
      kind: "lookup",
      values: ["1"],
    })
    const many = Array.from({ length: 80 }, (_, index) => String(index))
    const [active] = activeFilters([CLIENT], { client: many })
    expect(active?.draft).toHaveProperty("values.length", MAX_RECORD_VALUES)
    expect(normalizeFilter([CLIENT], { client: "2", utm: "x" })).toEqual({
      client: ["2"],
    })
  })
})
