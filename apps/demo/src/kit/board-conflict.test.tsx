import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { ApiError } from "@/registry/lib/api"
import {
  boardTest,
  cards,
  fakeServer,
  renderBoard,
  setupBoardTests,
  type Deal,
} from "./board.fixtures"

/**
 * Крок B2a (ADR-0116): дошка з `compare` — 409 одного перенесення показує порівняння замість повідомлення. Крок B2b
 * (ADR-0117): повтор із порівняння несе відповідь `prepareMove` і не питає вдруге.
 */

setupBoardTests()

/** Угоду 27 тим часом зберегли з іншою сумою: версія 2, колонка та сама. */
const SAVED: Deal = {
  id: "d-27",
  version: 2,
  title: "Угода 27",
  stage: "won",
  amount: 5000,
  owner: "u-1",
}

function conflictServer(
  current: Deal | null = SAVED,
  code: "conflict" | "request_id_reused" = "conflict",
) {
  const server = fakeServer()
  server.update.mockRejectedValueOnce(
    new ApiError(409, {
      code,
      message: "Conflict",
      current: current ?? undefined,
    }),
  )
  boardTest.options = {
    compare: (wanted, current) =>
      (["stage", "amount"] as const)
        .filter((key) => wanted[key] !== current[key])
        .map((key) => ({
          key,
          label: key === "stage" ? "Етап" : "Сума",
          mine: String(wanted[key]),
          theirs: String(current[key]),
        })),
  }
  return server
}

async function moveToNew(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: "Дії: Угода 27" }))
  await user.click(await screen.findByRole("menuitemradio", { name: "Нові" }))
  return screen.findByRole("dialog", { name: "Картку змінив інший користувач" })
}

describe("Board: порівняння на 409", () => {
  it("рядки — поля, що відрізняються; «Перемістити в…» повторює перенесення з новою версією", async () => {
    const user = userEvent.setup()
    const server = conflictServer()
    renderBoard(server)
    const dialog = await moveToNew(user)
    expect(
      within(dialog).getByText(/Поки ви переносили «Угода 27»/),
    ).toBeInTheDocument()
    const rows = within(dialog)
      .getAllByRole("row")
      .slice(1)
      .map((row) => row.textContent)
    expect(rows).toEqual(["Етапnewwon", "Сума10005000"])
    expect(screen.queryByText(/щойно змінив інший користувач/)).toBeNull()

    await user.click(
      within(dialog).getByRole("button", { name: "Перемістити в «Нові»" }),
    )
    await waitFor(() => {
      expect(cards("new")).toContain("Угода 27")
    })
    expect(server.update).toHaveBeenCalledTimes(2)
    expect(server.update.mock.lastCall?.[1]).toMatchObject({
      id: "d-27",
      data: { stage: "new" },
      previousData: { version: 2 },
    })
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Дії: Угода 27" }),
      ).toHaveFocus()
    })
  })

  it("«Залишити як є»: без запиту, картка на місці, фокус на неї", async () => {
    const user = userEvent.setup()
    const server = conflictServer()
    renderBoard(server)
    const dialog = await moveToNew(user)
    await user.click(
      within(dialog).getByRole("button", { name: "Залишити як є" }),
    )
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull()
    })
    expect(server.update).toHaveBeenCalledOnce()
    expect(cards("won")).toContain("Угода 27")
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Дії: Угода 27" }),
      ).toHaveFocus()
    })
  })

  it.each([
    ["без `current`", null],
    ["з записом іншої картки", { ...SAVED, id: "d-1" }],
    ["з версією не числом", { ...SAVED, version: "2" } as unknown as Deal],
    ["з колонкою не рядком", { ...SAVED, stage: 5 } as unknown as Deal],
    ["з іншим кодом", SAVED, "request_id_reused"] as const,
  ])(
    "409 %s — як без `compare`: повідомлення, без діалогу",
    async (_case, current, code?: "request_id_reused") => {
      const user = userEvent.setup()
      renderBoard(conflictServer(current, code))
      await user.click(
        await screen.findByRole("button", { name: "Дії: Угода 27" }),
      )
      await user.click(
        await screen.findByRole("menuitemradio", { name: "Нові" }),
      )
      expect(
        await screen.findByText(/«Угода 27» щойно змінив інший користувач/),
      ).toBeInTheDocument()
      expect(screen.queryByRole("dialog")).toBeNull()
    },
  )

  it("колега вже переніс картку туди ж — перенесено, без діалогу й повідомлення", async () => {
    const user = userEvent.setup()
    const server = conflictServer({ ...SAVED, stage: "new" })
    renderBoard(server)
    await user.click(
      await screen.findByRole("button", { name: "Дії: Угода 27" }),
    )
    await user.click(await screen.findByRole("menuitemradio", { name: "Нові" }))
    await waitFor(() => {
      expect(document.getElementById("erp-ui-announcer")).toHaveTextContent(
        "«Угода 27» тепер у колонці «Нові»",
      )
    })
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.queryByText(/щойно змінив інший користувач/)).toBeNull()
    expect(server.update).toHaveBeenCalledOnce()
  })

  it("другий конфлікт, поки діалог відкритий, — повідомленням; діалог лишається з першим", async () => {
    const user = userEvent.setup()
    const server = conflictServer()
    let rejectFirst: (reason: unknown) => void = () => undefined
    server.update.mockReset()
    server.update
      .mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            rejectFirst = reject
          }),
      )
      .mockRejectedValueOnce(
        new ApiError(409, {
          code: "conflict",
          message: "Conflict",
          current: SAVED,
        }),
      )
    renderBoard(server)
    await user.click(
      await screen.findByRole("button", { name: "Дії: Угода 26" }),
    )
    await user.click(await screen.findByRole("menuitemradio", { name: "Нові" }))
    const dialog = await moveToNew(user)
    rejectFirst(
      new ApiError(409, {
        code: "conflict",
        message: "Conflict",
        current: { ...SAVED, id: "d-26", title: "Угода 26" },
      }),
    )
    expect(
      await screen.findByText(/«Угода 26» щойно змінив інший користувач/),
    ).toBeInTheDocument()
    expect(within(dialog).getByText(/«Угода 27»/)).toBeInTheDocument()
  })

  it("повтор із порівняння — з відповіддю `prepareMove`, без другого питання", async () => {
    const user = userEvent.setup()
    const server = conflictServer()
    const prepareMove = vi.fn(() => Promise.resolve({ owner: "Причина" }))
    boardTest.options = { ...boardTest.options, prepareMove }
    renderBoard(server)
    const dialog = await moveToNew(user)
    await user.click(
      within(dialog).getByRole("button", { name: "Перемістити в «Нові»" }),
    )
    await waitFor(() => {
      expect(cards("new")).toContain("Угода 27")
    })
    expect(prepareMove).toHaveBeenCalledOnce()
    expect(server.update.mock.lastCall?.[1]).toMatchObject({
      data: { owner: "Причина", stage: "new" },
      previousData: { version: 2 },
    })
  })
})
