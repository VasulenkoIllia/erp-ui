import { zodResolver } from "@hookform/resolvers/zod"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { describe, expect, it, vi } from "vitest"
import { z } from "zod"

import { FormErrorSummary, FormField } from "@/registry/erp/form"
import {
  SegmentedControl,
  type SegmentedControlProps,
} from "@/registry/erp/segmented-control"

type View = "table" | "board" | "calendar"

const OPTIONS = [
  { value: "table", label: "Таблиця" },
  { value: "board", label: "Дошка" },
  { value: "calendar", label: "Календар", disabled: true },
] as const

function Controlled({
  onPick,
  ...props
}: Partial<SegmentedControlProps<View>> & { onPick?: () => void }) {
  const [view, setView] = useState<View>("table")
  return (
    <>
      <SegmentedControl<View>
        aria-label="Вигляд"
        options={OPTIONS}
        value={view}
        onValueChange={(next) => {
          setView(next)
          onPick?.()
        }}
        {...props}
      />
      <output>{view}</output>
    </>
  )
}

describe("SegmentedControl", () => {
  it("радіогрупа з назвою: клік вибирає, стрілка переходить і вибирає, вимкнений варіант пропускає", async () => {
    const user = userEvent.setup()
    render(<Controlled />)
    const group = screen.getByRole("radiogroup", { name: "Вигляд" })
    expect(group).toBeInTheDocument()
    const table = screen.getByRole("radio", { name: "Таблиця" })
    expect(table).toHaveAttribute("aria-checked", "true")
    await user.click(screen.getByRole("radio", { name: "Дошка" }))
    expect(screen.getByRole("status")).toHaveTextContent("board")
    await user.keyboard("{ArrowLeft}")
    expect(table).toHaveFocus()
    expect(screen.getByRole("status")).toHaveTextContent("table")
    // Календар вимкнений: стрілка вправо з «Дошки» повертається на «Таблицю», а не зупиняється на ньому.
    await user.click(screen.getByRole("radio", { name: "Дошка" }))
    await user.keyboard("{ArrowRight}")
    expect(table).toHaveFocus()
    expect(screen.getByRole("status")).toHaveTextContent("table")
  })

  it("одна зупинка Tab: фокус іде на вибраний сегмент", async () => {
    const user = userEvent.setup()
    render(
      <>
        <button type="button">До</button>
        <Controlled value="board" />
        <button type="button">Після</button>
      </>,
    )
    await user.click(screen.getByRole("button", { name: "До" }))
    await user.tab()
    expect(screen.getByRole("radio", { name: "Дошка" })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole("button", { name: "Після" })).toHaveFocus()
  })

  it("значення змінилось після появи — Tab заходить на вибраний сегмент; зупинка є й без вибору", async () => {
    const user = userEvent.setup()
    const { rerender } = render(<Controlled value="table" />)
    rerender(<Controlled value="board" />)
    await user.tab()
    expect(screen.getByRole("radio", { name: "Дошка" })).toHaveFocus()
    // Без вибору й на вимкненому варіанті зупинку тримає Base UI: одна, а не жодної.
    for (const value of [null, "calendar"] as const) {
      rerender(<Controlled value={value} />)
      expect(
        screen.getAllByRole("radio").filter((item) => item.tabIndex === 0),
      ).toHaveLength(1)
    }
  })

  it("лише читання: у порядку Tab, вибір не змінюється", async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    render(
      <>
        <button type="button">До</button>
        <Controlled readOnly onPick={onPick} />
      </>,
    )
    const group = screen.getByRole("radiogroup", { name: "Вигляд" })
    expect(group).toHaveAttribute("aria-readonly", "true")
    await user.click(screen.getByRole("button", { name: "До" }))
    await user.tab()
    expect(screen.getByRole("radio", { name: "Таблиця" })).toHaveFocus()
    await user.click(screen.getByRole("radio", { name: "Дошка" }))
    expect(onPick).not.toHaveBeenCalled()
    expect(screen.getByRole("radio", { name: "Таблиця" })).toHaveAttribute(
      "aria-checked",
      "true",
    )
  })

  it("вимкнено вся група: жоден варіант не вибирається", async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    render(<Controlled disabled onPick={onPick} />)
    await user.click(screen.getByRole("radio", { name: "Дошка" }))
    expect(onPick).not.toHaveBeenCalled()
    expect(screen.getByRole("radio", { name: "Дошка" })).toHaveAttribute(
      "aria-disabled",
      "true",
    )
  })

  it("сегмент лише з іконкою — назва з ariaLabel; значення йде у форму за name", () => {
    render(
      <form aria-label="Форма">
        <SegmentedControl
          aria-label="Пріоритет"
          name="priority"
          defaultValue="high"
          aria-invalid
          options={[
            { value: "low", label: <svg aria-hidden />, ariaLabel: "Низький" },
            { value: "high", label: <svg aria-hidden />, ariaLabel: "Високий" },
          ]}
        />
      </form>,
    )
    expect(screen.getByRole("radio", { name: "Високий" })).toHaveAttribute(
      "aria-checked",
      "true",
    )
    expect(
      screen.getByRole("radiogroup", { name: "Пріоритет" }),
    ).toHaveAttribute("aria-invalid", "true")
    const form = screen.getByRole("form", { name: "Форма" })
    expect(form).toHaveFormValues({ priority: "high" })
  })

  it("у формі: зі зведення помилок фокус іде на зупинку Tab групи", async () => {
    // Обов'язкове поле без вибору — `null`, як у перемикача на формі.
    const schema = z.object({
      scope: z
        .enum(["all", "mine"])
        .nullable()
        .refine((scope) => scope !== null, "Оберіть, хто бачить"),
    })
    function ScopeForm() {
      const form = useForm<z.input<typeof schema>>({
        shouldFocusError: false,
        resolver: zodResolver(schema),
        defaultValues: { scope: null },
      })
      return (
        <form
          noValidate
          onSubmit={(event) => {
            void form.handleSubmit(() => undefined)(event)
          }}
        >
          <FormErrorSummary
            errors={form.formState.errors}
            submitCount={form.formState.submitCount}
            labels={{ scope: "Хто бачить" }}
          />
          <FormField
            control={form.control}
            name="scope"
            label="Хто бачить"
            render={({ field, control, labelId }) => (
              <SegmentedControl
                {...control}
                aria-labelledby={labelId}
                value={field.value}
                onValueChange={field.onChange}
                options={[
                  { value: "all", label: "Усі" },
                  { value: "mine", label: "Мої" },
                ]}
              />
            )}
          />
          <button type="submit">Зберегти</button>
        </form>
      )
    }
    const user = userEvent.setup()
    render(<ScopeForm />)
    await user.click(screen.getByRole("button", { name: "Зберегти" }))
    const group = screen.getByRole("radiogroup", { name: "Хто бачить" })
    await vi.waitFor(() => {
      expect(group).toHaveAttribute("aria-invalid", "true")
    })
    await user.click(screen.getByRole("button", { name: /^Хто бачить:/ }))
    expect(screen.getByRole("radio", { name: "Усі" })).toHaveFocus()
  })
})
