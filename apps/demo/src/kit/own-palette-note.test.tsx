import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  CompanyPaletteSelect,
  OwnPaletteNote,
} from "@/registry/erp/company-selects"
import {
  getAppearance,
  getChosenAppearance,
  resetAppearance,
  setAppearance,
  setBrandAppearance,
  setChosenKept,
} from "@/registry/lib/appearance"

/** Крок Л6 (ADR-0124): адміністратор зі своєю палітрою змінює палітру компанії. */

const NOTE = /У вас своя палітра: Графіт/
const BUTTON = { name: "Показувати мені палітру компанії" }

function renderChoice() {
  render(
    <>
      <label htmlFor="palette">Палітра компанії</label>
      <CompanyPaletteSelect
        id="palette"
        value="teal"
        onValueChange={() => undefined}
      />
      <OwnPaletteNote finalFocus={() => document.getElementById("palette")} />
    </>,
  )
}

beforeEach(() => {
  setBrandAppearance({ palette: "teal" })
  setChosenKept(true)
})
afterEach(() => {
  act(() => {
    resetAppearance("palette")
    setBrandAppearance(null)
    setChosenKept(false)
  })
})

describe("підказка про свою палітру", () => {
  it("своєї палітри немає — немає й підказки", () => {
    renderChoice()
    expect(screen.queryByText(/У вас своя палітра/)).not.toBeInTheDocument()
  })

  it("кнопка повертає палітру компанії, фокус іде на вибір палітри", async () => {
    setAppearance({ palette: "graphite" })
    renderChoice()
    expect(screen.getByText(NOTE)).toBeVisible()

    await userEvent.click(screen.getByRole("button", BUTTON))
    expect(getChosenAppearance().palette).toBeUndefined()
    expect(getAppearance().palette).toBe("teal")
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument()
    expect(
      screen.getByRole("combobox", { name: "Палітра компанії" }),
    ).toHaveFocus()
  })

  it("сервер не запам'ятає, що свого вибору немає, — лише текст", () => {
    setChosenKept(false)
    setAppearance({ palette: "graphite" })
    renderChoice()
    expect(screen.getByText(NOTE)).toBeVisible()
    expect(screen.queryByRole("button", BUTTON)).not.toBeInTheDocument()
    // Відповідь сервера прийшла, поки форма відкрита.
    act(() => {
      setChosenKept(true)
    })
    expect(screen.getByRole("button", BUTTON)).toBeVisible()
  })
})
