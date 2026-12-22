import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useCallback, useMemo, useState } from "react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { DataTable } from "@/registry/erp/data-table"
import {
  PinButton,
  usePinButtonColumn,
  type PinButtonProps,
} from "@/registry/erp/pin-button"
import type { DataTableColumn } from "@/registry/lib/data-table-core"

/** Закріплення для свого сервера (ADR-0120): вибраний стан, відмови, фокус за записом. */

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }))

const save = vi.fn<PinButtonProps["onPinnedChange"]>()
beforeEach(() => {
  save.mockReset().mockResolvedValue(undefined)
  vi.mocked(toast.error).mockClear()
})

const pinButton = () => screen.getByRole("button", { name: "Закріпити вгорі" })

describe("PinButton", () => {
  it("поки запит іде — вибраний стан без повторів; далі відкріплює, навіть якщо список не перечитали", async () => {
    let done: () => void = () => undefined
    save.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          done = resolve
        }),
    )
    const user = userEvent.setup()
    render(
      <PinButton
        recordId={1}
        pinned={false}
        name="Р-1"
        variant="button"
        onPinnedChange={save}
      />,
    )
    await user.click(pinButton())
    expect(pinButton()).toHaveAttribute("aria-pressed", "true")
    expect(pinButton()).toHaveAttribute("aria-busy", "true")
    await user.click(pinButton())
    expect(save).toHaveBeenCalledExactlyOnceWith(true)
    done()
    await waitFor(() => {
      expect(pinButton()).not.toHaveAttribute("aria-busy")
    })
    expect(pinButton()).toHaveAttribute("aria-pressed", "true")
    await user.click(pinButton())
    expect(save).toHaveBeenLastCalledWith(false)
    await waitFor(() => {
      expect(pinButton()).toHaveAttribute("aria-pressed", "false")
    })
  })

  it("шапка картки для іншого запису — його стан, а не незавершений запит попереднього", async () => {
    let done: () => void = () => undefined
    save.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          done = resolve
        }),
    )
    const user = userEvent.setup()
    const header = (recordId: number) => (
      <PinButton
        recordId={recordId}
        pinned={false}
        name={`Р-${String(recordId)}`}
        variant="button"
        onPinnedChange={save}
      />
    )
    const { rerender } = render(header(1))
    await user.click(pinButton())
    rerender(header(2))
    expect(pinButton()).toHaveAttribute("aria-pressed", "false")
    done()
    await user.click(pinButton())
    expect(save).toHaveBeenLastCalledWith(true)
  })

  it.each([
    [
      () =>
        Promise.resolve({ kind: "message", message: "Не більше 3" } as const),
      "Не вдалося змінити закріплення: Не більше 3",
    ],
    [
      // `body.message` з `any`, якого в тілі відповіді немає.
      () =>
        Promise.resolve({
          kind: "message",
          message: undefined as unknown as string,
        } as const),
      "Не вдалося змінити закріплення: Помилка сервера. Спробуйте ще раз",
    ],
    [
      () => Promise.reject(new TypeError("Failed to fetch")),
      "Не вдалося змінити закріплення: Немає з'єднання з сервером",
    ],
  ])("відмова %# — сповіщення, кнопка як була", async (answer, text) => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined)
    save.mockImplementation(answer)
    const user = userEvent.setup()
    render(
      <PinButton
        recordId={1}
        pinned={false}
        name="Р-1"
        variant="button"
        onPinnedChange={save}
      />,
    )
    await user.click(pinButton())
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(text)
    })
    expect(pinButton()).toHaveAttribute("aria-pressed", "false")
    consoleError.mockRestore()
  })

  it("колонка таблиці: фокус іде за записом на нове місце", async () => {
    interface Row {
      id: number
      name: string
      pinned: boolean
    }
    function Table() {
      const [rows, setRows] = useState<Row[]>([
        { id: 1, name: "Перший", pinned: false },
        { id: 2, name: "Другий", pinned: false },
      ])
      const pin = usePinButtonColumn<Row>(
        useCallback(
          (row) => ({
            recordId: row.id,
            pinned: row.pinned,
            name: row.name,
            onPinnedChange: async (pinned) => {
              await Promise.resolve()
              setRows((now) =>
                now
                  .map((item) =>
                    item.id === row.id ? { ...item, pinned } : item,
                  )
                  .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
              )
            },
          }),
          [],
        ),
      )
      const columns = useMemo<DataTableColumn<Row>[]>(
        () => [pin, { id: "name", header: "Назва", cell: (row) => row.name }],
        [pin],
      )
      return (
        <DataTable
          label="Записи"
          columns={columns}
          rows={rows}
          getRowId={(row) => String(row.id)}
        />
      )
    }
    const user = userEvent.setup()
    render(<Table />)
    await user.click(
      screen.getByRole("button", { name: "Закріпити вгорі: Другий" }),
    )
    await waitFor(() => {
      expect(
        screen
          .getAllByRole("button", { name: /^Закріпити вгорі: / })
          .map((item) => item.getAttribute("aria-label")),
      ).toEqual(["Закріпити вгорі: Другий", "Закріпити вгорі: Перший"])
    })
    const moved = screen.getByRole("button", {
      name: "Закріпити вгорі: Другий",
    })
    expect(moved).toHaveAttribute("aria-pressed", "true")
    await waitFor(() => {
      expect(moved).toHaveFocus()
    })
  })
})
