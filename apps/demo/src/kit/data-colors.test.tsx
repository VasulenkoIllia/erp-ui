import tokens from "@design/palette-tokens.json"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"

import { DataColorBadge, DataColorDot } from "@/registry/erp/data-color"
import { DataColorPicker } from "@/registry/erp/data-color-picker"
import {
  DATA_COLORS,
  dataColorSchema,
  isDataColor,
  type DataColor,
} from "@/registry/lib/data-colors"

/** Код кольору як дані зі старого запису проекту: кіт його не показує. */
const UNKNOWN_COLOR = "#ff0000" // erp-ui: allow-raw-value — код кольору як дані, яких кіт не показує

describe("кольори даних (ADR-0118)", () => {
  it("набір кіта той самий, що в токенах тем, і в тому ж порядку", () => {
    expect(tokens.dataColors.order).toEqual(DATA_COLORS)
    expect(dataColorSchema.safeParse("blue").success).toBe(true)
    expect(dataColorSchema.safeParse(UNKNOWN_COLOR).success).toBe(false)
    expect(isDataColor("teal")).toBe(true)
    expect(isDataColor("navy")).toBe(false)
  })

  it("кружечок — прикраса; невідома назва — сірий; мітка з повним підписом у title", () => {
    const { container } = render(
      <>
        <DataColorDot color="red" />
        <DataColorDot color={UNKNOWN_COLOR} />
        <DataColorBadge color="blue">Консультація</DataColorBadge>
      </>,
    )
    const dots = container.querySelectorAll('[data-slot="data-color-dot"]')
    expect(dots[0]).toHaveAttribute("aria-hidden", "true")
    expect(dots[0]).toHaveClass("bg-data-red")
    expect(dots[1]).toHaveAttribute("data-color", "gray")
    const badge = screen.getByText("Консультація").closest("[data-slot]")
    expect(badge).toHaveAttribute("data-color", "blue")
    expect(badge).toHaveAttribute("title", "Консультація")
    expect(badge).toHaveClass("bg-data-blue-soft", "text-data-blue-foreground")
    expect(badge).not.toHaveClass("bg-secondary", "text-secondary-foreground")
  })
})

function Controlled({ onChange }: { onChange?: (color: DataColor) => void }) {
  const [color, setColor] = useState<DataColor>("blue")
  return (
    <DataColorPicker
      aria-label="Колір послуги"
      value={color}
      onValueChange={(next) => {
        setColor(next)
        onChange?.(next)
      }}
    />
  )
}

describe("DataColorPicker", () => {
  it("10 кольорів із назвами, вибраний — позначений і підписаний; клік і стрілки змінюють вибір", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Controlled onChange={onChange} />)
    const group = screen.getByRole("radiogroup", { name: "Колір послуги" })
    expect(group).toBeInTheDocument()
    expect(screen.getAllByRole("radio")).toHaveLength(10)
    expect(screen.getByRole("radio", { name: "Синій" })).toHaveAttribute(
      "aria-checked",
      "true",
    )
    expect(screen.getByText("Синій", { selector: "span" })).toBeVisible()
    await user.click(screen.getByRole("radio", { name: "Червоний" }))
    expect(onChange).toHaveBeenLastCalledWith("red")
    await user.keyboard("{ArrowLeft}")
    expect(onChange).toHaveBeenLastCalledWith("pink")
    expect(screen.getByRole("radio", { name: "Рожевий" })).toHaveFocus()
  })

  it("без значення нічого не вибрано; лише читання не змінює; форма отримує назву", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <form aria-label="Форма">
        <DataColorPicker
          aria-label="Колір"
          name="color"
          readOnly
          defaultValue="green"
          onValueChange={onChange}
        />
        <DataColorPicker aria-label="Без кольору" />
      </form>,
    )
    expect(screen.getByRole("radiogroup", { name: "Колір" })).toHaveAttribute(
      "aria-readonly",
      "true",
    )
    await user.click(screen.getAllByRole("radio", { name: "Синій" })[0])
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByRole("form", { name: "Форма" })).toHaveFormValues({
      color: "green",
    })
    const empty = screen.getByRole("radiogroup", { name: "Без кольору" })
    expect(empty.querySelectorAll('[aria-checked="true"]')).toHaveLength(0)
  })

  it("значення, що прийшло пізніше (запис завантажився), і назва поза набором", () => {
    const { rerender } = render(<DataColorPicker aria-label="Колір" />)
    expect(screen.queryByRole("radio", { checked: true })).toBeNull()
    rerender(<DataColorPicker aria-label="Колір" value="teal" />)
    expect(screen.getByRole("radio", { name: "Бірюзовий" })).toHaveAttribute(
      "aria-checked",
      "true",
    )
    expect(screen.getByText("Бірюзовий", { selector: "span" })).toBeVisible()
    rerender(
      <DataColorPicker aria-label="Колір" value={UNKNOWN_COLOR as DataColor} />,
    )
    expect(screen.queryByRole("radio", { checked: true })).toBeNull()
    expect(screen.queryByText(/dataColors/)).toBeNull()
  })

  it("значення змінилось після появи — Tab заходить на вибраний колір", async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <DataColorPicker aria-label="Колір" value="blue" />,
    )
    rerender(<DataColorPicker aria-label="Колір" value="teal" />)
    await user.tab()
    expect(screen.getByRole("radio", { name: "Бірюзовий" })).toHaveFocus()
    rerender(<DataColorPicker aria-label="Колір" value={null} />)
    expect(
      screen.getAllByRole("radio").filter((item) => item.tabIndex === 0),
    ).toHaveLength(1)
  })
})
