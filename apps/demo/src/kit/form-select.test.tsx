import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { describe, expect, it, vi } from "vitest"

import { FormField } from "@/registry/erp/form"
import { FormSelect, type FormSelectItem } from "@/registry/erp/form-select"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/registry/ui/select"

/** Крок Л6: вибраний варіант зник зі списку, а поле не змінює значення само (ADR-0124). */

const SOURCES: FormSelectItem<string>[] = [
  { value: "site", label: "Сайт" },
  { value: "ads", label: "Реклама" },
  { value: "fair", label: "Виставка" },
]
const without = (value: string) =>
  SOURCES.filter((item) => item.value !== value)

function renderSelect(
  initial: string,
  props: { missingLabel?: string; readOnly?: boolean } = {},
  first: readonly FormSelectItem<string>[] = SOURCES,
) {
  const onValueChange = vi.fn()
  function Field({ items }: { items: readonly FormSelectItem<string>[] }) {
    const [value, setValue] = useState(initial)
    return (
      <>
        <FormSelect
          aria-label="Джерело"
          items={items}
          value={value}
          placeholder="Не вибрано"
          {...props}
          onValueChange={(next) => {
            onValueChange(next)
            setValue(next)
          }}
        />
        <output data-testid="value">{JSON.stringify(value)}</output>
      </>
    )
  }
  const view = render(<Field items={first} />)
  return {
    onValueChange,
    unmount: view.unmount,
    /** Перелік перечитано із сервера. */
    reread: (items: readonly FormSelectItem<string>[]) => {
      view.rerender(<Field items={items} />)
    },
  }
}

const field = () => screen.getByRole("combobox", { name: "Джерело" })
/** Текст поля без стрілки. */
const shown = () =>
  field().querySelector('[data-slot="select-value"]')?.textContent

async function choose(name: string) {
  const user = userEvent.setup()
  await user.click(field())
  await user.click(await screen.findByRole("option", { name }))
  await waitFor(() => {
    expect(field()).toHaveAttribute("aria-expanded", "false")
  })
}

describe("вибраний варіант зник зі списку", () => {
  it("лишається вибране, а не те, з чим форму відкрили", async () => {
    const { onValueChange, reread } = renderSelect("site")
    await choose("Реклама")
    onValueChange.mockClear()
    reread(without("ads"))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(screen.getByTestId("value")).toHaveTextContent('"ads"')
  })

  it("збережене значення не стає порожнім", async () => {
    const { onValueChange, reread } = renderSelect("site")
    await userEvent.click(field())
    await userEvent.keyboard("{Escape}")
    reread(without("site"))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(screen.getByTestId("value")).toHaveTextContent('"site"')
  })

  it("досить фокуса на полі: список не відкривали", async () => {
    const { onValueChange, reread } = renderSelect("site")
    await userEvent.tab()
    expect(field()).toHaveFocus()
    await waitFor(() => {
      expect(screen.queryAllByRole("option", { hidden: true })).toHaveLength(3)
    })
    reread(without("site"))
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it("нічого не вибрано: оновлений список не вибирає й не дає null", async () => {
    const { onValueChange, reread } = renderSelect("")
    await userEvent.click(field())
    await userEvent.keyboard("{Escape}")
    reread(without("fair"))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(shown()).toBe("Не вибрано")
  })
})

const optionNames = async () =>
  (await screen.findAllByRole("option")).map((option) => option.textContent)

describe("що бачить людина, коли варіант зник", () => {
  it("вибране з поміткою в полі й першим пунктом списку", async () => {
    const { reread } = renderSelect("ads")
    reread(without("ads"))
    expect(shown()).toBe("Реклама · немає в списку")
    await userEvent.click(field())
    expect(await optionNames()).toEqual([
      "Реклама · немає в списку",
      "Сайт",
      "Виставка",
    ])
    expect(screen.getByRole("option", { name: /Реклама/ })).toHaveAttribute(
      "aria-selected",
      "true",
    )
  })

  it("вибрала інше: зниклого в списку більше немає, а вибір лишається її", async () => {
    const { onValueChange, reread } = renderSelect("site")
    await choose("Реклама")
    reread(without("ads"))
    onValueChange.mockClear()
    await choose("Виставка")
    expect(onValueChange.mock.calls).toEqual([["fair"]])
    expect(shown()).toBe("Виставка")
    await userEvent.click(field())
    expect(await optionNames()).toEqual(["Сайт", "Виставка"])
  })

  it("варіант повернули в довідник — помітки немає", () => {
    const { reread } = renderSelect("ads")
    reread(without("ads"))
    reread(SOURCES)
    expect(shown()).toBe("Реклама")
  })

  it("назву невідомого значення дає запис, а без неї видно саме значення", () => {
    const named = renderSelect("old", { missingLabel: "Стара реклама" })
    expect(shown()).toBe("Стара реклама · немає в списку")
    named.unmount()
    renderSelect("old")
    expect(shown()).toBe("old · немає в списку")
  })

  it("назва із запису не підписує інше зникле значення", async () => {
    const { reread } = renderSelect(
      "ads",
      { missingLabel: "Реклама" },
      without("ads"),
    )
    await choose("Виставка")
    reread(SOURCES.slice(0, 1))
    expect(shown()).toBe("Виставка · немає в списку")
  })

  it("варіанти ще вантажаться чи поле лише для читання — без помітки", () => {
    const loading = renderSelect("ads", { missingLabel: "Реклама" }, [])
    expect(shown()).toBe("Реклама")
    loading.unmount()
    renderSelect(
      "ads",
      { missingLabel: "Реклама", readOnly: true },
      without("ads"),
    )
    expect(shown()).toBe("Реклама")
  })
})

describe("вибір людини доходить", () => {
  it("літера на закритому полі, де вибраного вже немає", async () => {
    const { onValueChange, reread } = renderSelect("ads")
    await userEvent.tab()
    await waitFor(() => {
      expect(screen.queryAllByRole("option", { hidden: true })).toHaveLength(3)
    })
    reread(without("ads"))
    await userEvent.keyboard("в")
    expect(onValueChange.mock.calls).toEqual([["fair"]])
    expect(shown()).toBe("Виставка")
  })

  it("автозаповнення браузера", async () => {
    const { onValueChange } = renderSelect("site")
    const input = document.querySelector("input[aria-hidden]")
    if (!input) throw new Error("немає прихованого поля")
    fireEvent.change(input, { target: { value: "fair" } })
    await waitFor(() => {
      expect(onValueChange.mock.calls).toEqual([["fair"]])
    })
  })
})

describe("значення й список змінилися разом", () => {
  const days = (count: number): FormSelectItem<number>[] =>
    Array.from({ length: count }, (_, index) => ({
      value: index + 1,
      label: String(index + 1),
    }))

  it("лишається нове значення, а не початкове", async () => {
    const onValueChange = vi.fn()
    const day = (count: number, value: number) => (
      <FormSelect
        aria-label="День"
        items={days(count)}
        value={value}
        onValueChange={onValueChange}
      />
    )
    const view = render(day(31, 15))
    await userEvent.click(screen.getByRole("combobox"))
    await screen.findByRole("option", { name: "31" })
    await userEvent.keyboard("{Escape}")
    await waitFor(() => {
      expect(screen.queryByRole("option")).not.toBeInTheDocument()
    })
    view.rerender(day(31, 31))
    // Місяць змінили на лютий: 31-го вже немає ні в списку, ні в полі.
    view.rerender(day(28, 28))
    await userEvent.click(screen.getByRole("combobox"))
    expect(await screen.findAllByRole("option")).toHaveLength(28)
    expect(onValueChange).not.toHaveBeenCalled()
  })
})

it("форма зберігає вибране, а не початкове", async () => {
  const onSubmit = vi.fn()
  function LeadForm({ items }: { items: readonly FormSelectItem<string>[] }) {
    const form = useForm({ defaultValues: { source: "site" } })
    return (
      <form
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            onSubmit(values)
          })(event)
        }}
      >
        <FormField
          control={form.control}
          name="source"
          label="Джерело"
          render={({ field: input, control }) => (
            <FormSelect
              {...control}
              ref={input.ref}
              items={items}
              value={input.value}
              onValueChange={input.onChange}
              onBlur={input.onBlur}
            />
          )}
        />
        <button type="submit">Зберегти</button>
      </form>
    )
  }
  const view = render(<LeadForm items={SOURCES} />)
  await choose("Реклама")
  view.rerender(<LeadForm items={without("ads")} />)
  await userEvent.click(screen.getByRole("button", { name: "Зберегти" }))
  await waitFor(() => {
    expect(onSubmit).toHaveBeenCalledWith({ source: "ads" })
  })
})

describe("ui/select без FormSelect", () => {
  const list = (items: readonly FormSelectItem<string>[]) => (
    <SelectContent>
      {items.map((item) => (
        <SelectItem key={item.value} value={item.value}>
          {item.label}
        </SelectItem>
      ))}
    </SelectContent>
  )

  it("зниклий пункт не змінює ні значення проекту, ні власного", async () => {
    const onValueChange = vi.fn()
    const view = (items: readonly FormSelectItem<string>[]) => (
      <>
        <Select items={SOURCES} value="ads" onValueChange={onValueChange}>
          <SelectTrigger aria-label="Кероване">
            <SelectValue />
          </SelectTrigger>
          {list(items)}
        </Select>
        <Select
          items={SOURCES}
          defaultValue="ads"
          onValueChange={onValueChange}
        >
          <SelectTrigger aria-label="Власне">
            <SelectValue />
          </SelectTrigger>
          {list(items)}
        </Select>
      </>
    )
    const { rerender } = render(view(SOURCES))
    for (const name of ["Кероване", "Власне"]) {
      await userEvent.click(screen.getByRole("combobox", { name }))
      await userEvent.keyboard("{Escape}")
    }
    rerender(view(without("ads")))
    expect(onValueChange).not.toHaveBeenCalled()
    for (const name of ["Кероване", "Власне"])
      expect(screen.getByRole("combobox", { name })).toHaveTextContent(
        "Реклама",
      )
  })

  it("обробник клавіш проекту на кнопці поля працює", async () => {
    const onKeyDown = vi.fn()
    render(
      <Select items={SOURCES} defaultValue="site">
        <SelectTrigger aria-label="Джерело" onKeyDown={onKeyDown}>
          <SelectValue />
        </SelectTrigger>
        {list(SOURCES)}
      </Select>,
    )
    await userEvent.tab()
    await userEvent.keyboard("{ArrowDown}")
    expect(onKeyDown).toHaveBeenCalledOnce()
    expect(
      within(await screen.findByRole("listbox")).getAllByRole("option"),
    ).toHaveLength(3)
  })
})
