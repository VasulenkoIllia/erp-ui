import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  Kanban,
  type KanbanColumn,
  type KanbanColumnsEdit,
} from "@/registry/erp/kanban"
import { columnPlaceAt } from "@/registry/erp/kanban-column-drag"
import { cardKeyWithColumns } from "@/registry/erp/kanban-columns-editor"
import { KanbanQuickCreate } from "@/registry/erp/kanban-quick-create"
import { moveItem } from "@/registry/lib/reorder"

/**
 * Крок Л4 (ADR-0122): колонки дошки змінює людина — меню, поле назви, порядок до відповіді сервера, видалення з
 * вибором, куди перейдуть картки. Саме перетягування — e2e `light-boards.spec.ts`: у jsdom його немає.
 */

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

interface Card {
  id: string
}
type Column = Pick<KanbanColumn<Card>, "id" | "label" | "total">

const COLUMNS: Column[] = [
  { id: "new", label: "Нові", total: 3 },
  { id: "doing", label: "У роботі", total: 0 },
  { id: "done", label: "Готово" },
]

type Actions = Required<Omit<KanbanColumnsEdit, "deniedReason">>
const onAdd = vi.fn<Actions["onAdd"]>()
const onRename = vi.fn<Actions["onRename"]>()
const onMove = vi.fn<Actions["onMove"]>()
const onDelete = vi.fn<Actions["onDelete"]>()
const ACTIONS: Actions = { onAdd, onRename, onMove, onDelete }

beforeEach(() => {
  for (const action of [onAdd, onRename, onMove, onDelete])
    action.mockReset().mockResolvedValue(undefined)
  vi.mocked(toast.error).mockClear()
  vi.mocked(toast.success).mockClear()
})

let dropColumn: (id: string) => void = () => undefined

/** Сторінка проекту: дія міняє колонки, як після перечитування з сервера. */
function Board({
  initial = COLUMNS,
  edit = ACTIONS,
  narrow = false,
}: {
  initial?: Column[]
  edit?: KanbanColumnsEdit
  narrow?: boolean
}) {
  const [columns, setColumns] = useState(initial)
  // Колонку видалив інший: дошка перечитала колонки.
  useEffect(() => {
    dropColumn = (id) => {
      setColumns((now) => now.filter((column) => column.id !== id))
    }
  }, [])
  return (
    <Kanban<Card>
      label="Задачі"
      columns={columns.map((column) => ({ ...column, cards: [] }))}
      getCardId={(card) => card.id}
      renderCard={(card) => card.id}
      narrow={narrow}
      columnsEdit={{
        ...edit,
        ...(edit.onAdd
          ? {
              onAdd: async (label) => {
                const failure = await edit.onAdd?.(label)
                if (failure) return failure
                setColumns((now) => [...now, { id: label, label }])
                return undefined
              },
            }
          : {}),
        ...(edit.onMove
          ? {
              onMove: async (id, index) => {
                const failure = await edit.onMove?.(id, index)
                if (failure) return failure
                setColumns((now) =>
                  moveItem(
                    now,
                    now.findIndex((column) => column.id === id),
                    index,
                  ),
                )
                return undefined
              },
            }
          : {}),
        ...(edit.onDelete
          ? {
              onDelete: async (id, moveTo) => {
                const failure = await edit.onDelete?.(id, moveTo)
                if (failure) return failure
                setColumns((now) => now.filter((column) => column.id !== id))
                return undefined
              },
            }
          : {}),
      }}
    />
  )
}

const names = () =>
  screen
    .getAllByRole("heading", { level: 2 })
    .map((heading) => heading.firstChild?.textContent)
const menuButton = (column: string) =>
  screen.getByRole("button", { name: `Дії з колонкою «${column}»` })

async function choose(column: string, item: string) {
  const user = userEvent.setup()
  await user.click(menuButton(column))
  await user.click(await screen.findByRole("menuitem", { name: item }))
  return user
}

/** Відповідь сервера, яку тест віддає сам. */
function pendingAnswer() {
  let answer: (failure?: { kind: "message"; message: string }) => void = () =>
    undefined
  const promise = new Promise<{ kind: "message"; message: string } | undefined>(
    (resolve) => {
      answer = resolve
    },
  )
  return {
    promise,
    answer: (failure?: Parameters<typeof answer>[0]) => answer(failure),
  }
}

describe("Kanban: колонки змінює людина", () => {
  it("без columnsEdit — ні меню, ні «Додати колонку»; дія без функції не показується", async () => {
    const { unmount } = render(
      <Kanban<Card>
        label="Задачі"
        columns={COLUMNS}
        getCardId={(card) => card.id}
        renderCard={(card) => card.id}
        narrow={false}
      />,
    )
    expect(screen.queryByRole("button")).toBeNull()
    unmount()

    render(<Board edit={{ onRename }} />)
    expect(screen.queryByRole("button", { name: "Додати колонку" })).toBeNull()
    await userEvent.setup().click(menuButton("Нові"))
    expect(
      (await screen.findAllByRole("menuitem")).map((item) => item.textContent),
    ).toEqual(["Перейменувати"])
  })

  it("порядок: нове місце до відповіді, другу перестановку до неї не приймає, відмова повертає", async () => {
    const first = pendingAnswer()
    onMove.mockReturnValueOnce(first.promise)
    render(<Board />)
    const user = await choose("Нові", "Перемістити праворуч")
    expect(names()).toEqual(["У роботі", "Нові", "Готово"])
    expect(onMove).toHaveBeenCalledExactlyOnceWith("new", 1)

    await user.click(menuButton("Готово"))
    expect(
      await screen.findByRole("menuitem", { name: "Перемістити ліворуч" }),
    ).toHaveAttribute("aria-disabled", "true")
    await user.keyboard("{Escape}")

    first.answer({ kind: "message", message: "Дошку закрито" })
    await waitFor(() => {
      expect(names()).toEqual(["Нові", "У роботі", "Готово"])
    })
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      "Не вдалося перемістити колонку «Нові»: Дошку закрито",
    )
  })

  it("крайні колонки: ліворуч від першої й праворуч від останньої — неактивні", async () => {
    const user = userEvent.setup()
    render(<Board />)
    await user.click(menuButton("Нові"))
    expect(
      await screen.findByRole("menuitem", { name: "Перемістити ліворуч" }),
    ).toHaveAttribute("aria-disabled", "true")
    await user.keyboard("{Escape}")
    await user.click(menuButton("Готово"))
    expect(
      await screen.findByRole("menuitem", { name: "Перемістити праворуч" }),
    ).toHaveAttribute("aria-disabled", "true")
  })

  it("перейменування: кинута помилка мережі — причина під полем, введене лишається; та сама назва — без запиту", async () => {
    const consoleError = vi.spyOn(console, "error").mockReturnValue()
    render(<Board />)
    const user = await choose("Нові", "Перейменувати")
    const field = await screen.findByRole("textbox", {
      name: "Нова назва колонки «Нові»",
    })
    onRename.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    await user.clear(field)
    await user.type(field, "  Черга {Enter}")
    expect(onRename).toHaveBeenCalledExactlyOnceWith("new", "Черга")
    expect(await screen.findByRole("alert")).toHaveTextContent(/з'єднання/i)
    expect(field).toHaveFocus()
    // Список карток має назву й тоді, коли її замінило поле.
    expect(names()[0]).toBe("Нові")

    await user.clear(field)
    await user.type(field, "Нові{Enter}")
    await waitFor(() => {
      expect(menuButton("Нові")).toHaveFocus()
    })
    expect(onRename).toHaveBeenCalledTimes(1)
    consoleError.mockRestore()
  })

  it("видалення: картки — в сусідню чи вибрану колонку; відмова лишає вікно з причиною", async () => {
    onDelete.mockResolvedValueOnce({ kind: "server" })
    render(<Board />)
    const user = await choose("У роботі", "Видалити колонку")
    const dialog = await screen.findByRole("alertdialog", {
      name: "Видалити колонку «У роботі»?",
    })
    // Порожню на дошці колонку теж питаємо: фільтр міг сховати картки.
    expect(dialog).toHaveTextContent("Усі її картки перейдуть у вибрану")
    expect(dialog).not.toHaveTextContent("Зараз на дошці")
    const confirm = within(dialog).getByRole("button", {
      name: "Видалити колонку",
    })
    await user.click(confirm)
    expect(onDelete).toHaveBeenLastCalledWith("doing", "new")
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument()

    await user.click(
      within(dialog).getByRole("combobox", { name: "Куди перенести картки" }),
    )
    await user.click(await screen.findByRole("option", { name: "Готово" }))
    await user.click(confirm)
    expect(onDelete).toHaveBeenLastCalledWith("doing", "done")
    await waitFor(() => {
      expect(names()).toEqual(["Нові", "Готово"])
    })
    await waitFor(() => {
      expect(menuButton("Готово")).toHaveFocus()
    })
  })

  it("видалення: вибрану колонку видалив інший — вікно не вибирає іншу саме", async () => {
    render(<Board />)
    const user = await choose("Нові", "Видалити колонку")
    const dialog = await screen.findByRole("alertdialog")
    const target = within(dialog).getByRole("combobox")
    // Не та, що вибрана спершу: до неї список вибору повертається сам, коли пункт зникає.
    expect(target).toHaveTextContent("У роботі")
    await user.click(target)
    await user.click(await screen.findByRole("option", { name: "Готово" }))
    act(() => {
      dropColumn("done")
    })
    await waitFor(() => {
      expect(target).toHaveTextContent("Виберіть колонку")
    })
    const confirm = within(dialog).getByRole("button", {
      name: "Видалити колонку",
    })
    await user.click(confirm)
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Вибраної колонки вже немає. Виберіть іншу",
    )
    expect(onDelete).not.toHaveBeenCalled()
    // Новий вибір прибирає помилку.
    await user.click(target)
    await user.click(await screen.findByRole("option", { name: "У роботі" }))
    expect(target).toHaveTextContent("У роботі")
    expect(within(dialog).queryByRole("alert")).toBeNull()

    act(() => {
      dropColumn("doing")
    })
    await user.click(confirm)
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Останню колонку не видаляють",
    )
    expect(onDelete).not.toHaveBeenCalled()
  })

  it("перейменування лишили відкритим — фокус після вікна видалення не губиться", async () => {
    render(<Board />)
    await choose("Нові", "Перейменувати")
    const user = await choose("Готово", "Видалити колонку")
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Скасувати",
      }),
    )
    await waitFor(() => {
      expect(menuButton("Готово")).toHaveFocus()
    })
    expect(screen.getByRole("textbox")).toHaveValue("Нові")
  })

  it("поле закрили, поки йшов запит: поле лише для читання, відмову видно сповіщенням", async () => {
    const answer = pendingAnswer()
    onRename.mockReturnValueOnce(answer.promise)
    render(<Board />)
    const user = await choose("Нові", "Перейменувати")
    const field = await screen.findByRole("textbox")
    await user.clear(field)
    await user.type(field, "Черга{Enter}")
    expect(field).toHaveAttribute("readonly")
    await user.keyboard("{Escape}")
    expect(screen.queryByRole("textbox")).toBeNull()
    answer.answer({ kind: "message", message: "Така назва вже є" })
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledExactlyOnceWith(
        "Не вдалося зберегти «Черга»: Така назва вже є",
      )
    })
  })

  it("останню колонку не видаляють: причина в меню", async () => {
    render(<Board initial={COLUMNS.slice(0, 1)} />)
    await userEvent.setup().click(menuButton("Нові"))
    expect(
      await screen.findByRole("menuitem", { name: "Видалити колонку" }),
    ).toHaveAttribute("aria-disabled", "true")
    expect(
      screen.getByRole("menuitem", { name: "Останню колонку не видаляють" }),
    ).toBeInTheDocument()
  })

  it("без права — лише причина, запитів немає", async () => {
    render(<Board edit={{ ...ACTIONS, deniedReason: "Змінює керівник" }} />)
    await userEvent.setup().click(menuButton("Нові"))
    expect(
      (await screen.findAllByRole("menuitem")).map((item) => item.textContent),
    ).toEqual(["Змінює керівник"])
  })

  it("вузький контейнер: переставлена колонка лишається на екрані, нове місце — сповіщенням", async () => {
    render(<Board narrow />)
    await choose("Нові", "Перемістити праворуч")
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledExactlyOnceWith(
        "Колонка «Нові» тепер на місці 2 з 3",
      )
    })
    expect(names()).toEqual(["Нові"])
  })

  it("вузький контейнер: інша колонка в перемикачі закриває поле перейменування", async () => {
    render(<Board narrow />)
    const user = await choose("Нові", "Перейменувати")
    const pick = async (from: string, to: string) => {
      const shown = screen.getByRole("combobox", { name: "Колонка" })
      expect(shown).toHaveTextContent(from)
      await user.click(shown)
      await user.click(await screen.findByRole("option", { name: to }))
    }
    await pick("Нові", "Готово")
    await pick("Готово", "Нові: 3")
    expect(menuButton("Нові")).toBeInTheDocument()
    expect(screen.queryByRole("textbox")).toBeNull()
  })

  it("порожня дошка: перша колонка з'явилась, а поле лишається з фокусом для наступної назви", async () => {
    const user = userEvent.setup()
    render(<Board initial={[]} />)
    expect(screen.getByText("Колонок ще немає")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Додати колонку" }))
    const field = screen.getByRole("textbox", { name: "Назва нової колонки" })
    await user.type(field, "Перша{Enter}")
    expect(onAdd).toHaveBeenCalledExactlyOnceWith("Перша")
    await waitFor(() => {
      expect(names()).toEqual(["Перша"])
    })
    // Те саме поле, а не нове: набране, поки дошка перечитувалась, не зникає.
    expect(field).toBeInTheDocument()
    expect(field).toHaveValue("")
    expect(field).toHaveFocus()
    await user.keyboard("Друга{Enter}")
    await waitFor(() => {
      expect(names()).toEqual(["Перша", "Друга"])
    })
  })
})

it("швидке створення картки: кинута помилка — причина під полем, а не вічний спінер", async () => {
  const consoleError = vi.spyOn(console, "error").mockReturnValue()
  const user = userEvent.setup()
  const onCreate = vi
    .fn<(name: string) => Promise<string | undefined>>()
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValueOnce(undefined)
  render(<KanbanQuickCreate column="Нові" onCreate={onCreate} />)
  await user.click(screen.getByRole("button"))
  await user.keyboard("Дзвінок{Enter}")
  expect(await screen.findByRole("alert")).toHaveTextContent(/з'єднання/i)
  await user.keyboard("{Enter}")
  await waitFor(() => {
    expect(screen.getByRole("textbox")).toHaveValue("")
  })
  expect(onCreate).toHaveBeenCalledTimes(2)
  consoleError.mockRestore()
})

it("ключ картки бере й перелік колонок: нова назва видна в «Перемістити в…»", () => {
  const key = cardKeyWithColumns((card: Card) => card.id, COLUMNS)
  const renamed = cardKeyWithColumns(
    (card: Card) => card.id,
    COLUMNS.map((column) => ({ ...column, label: `${column.label}!` })),
  )
  expect(key?.({ id: "1" })).not.toBe(renamed?.({ id: "1" }))
  expect(cardKeyWithColumns(undefined, COLUMNS)).toBeUndefined()
})

describe("місце перетягнутої колонки", () => {
  const slot = (left: number, width: number) => {
    const element = document.createElement("div")
    element.getBoundingClientRect = () => new DOMRect(left, 0, width, 40)
    return element
  }
  const slots = [slot(0, 100), slot(112, 100), slot(224, 48)]

  it("найближча шапка й половина, над якою курсор; за краєм дошки — крайня", () => {
    const at = (x: number) => {
      const place = columnPlaceAt(slots, x)
      return place && [place.index, place.edge]
    }
    expect(at(10)).toEqual([0, "before"])
    expect(at(90)).toEqual([0, "after"])
    expect(at(109)).toEqual([1, "before"])
    expect(at(230)).toEqual([2, "before"])
    expect(at(900)).toEqual([2, "after"])
    expect(columnPlaceAt([], 10)).toBeUndefined()
  })

  it("moveItem: на край і за край; невідоме місце лишає список", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"])
    expect(moveItem(["a", "b", "c"], 2, -1)).toEqual(["c", "a", "b"])
    expect(moveItem(["a", "b", "c"], 5, 0)).toEqual(["a", "b", "c"])
    expect(moveItem(["a", "b", "c"], -1, 0)).toEqual(["a", "b", "c"])
  })
})
