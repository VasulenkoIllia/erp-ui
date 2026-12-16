import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createPortal } from "react-dom"
import { describe, expect, it, vi } from "vitest"

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/registry/ui/context-menu"

describe("ContextMenu", () => {
  it("правий клік відкриває меню, пункт виконує дію й закриває меню", async () => {
    const user = userEvent.setup()
    const onRename = vi.fn()
    const onDelete = vi.fn()
    render(
      <ContextMenu>
        <ContextMenuTrigger>Рахунок № 12</ContextMenuTrigger>
        <ContextMenuContent aria-label="Дії з рахунком">
          <ContextMenuItem onClick={onRename}>Перейменувати</ContextMenuItem>
          <ContextMenuItem variant="destructive" onClick={onDelete}>
            Видалити
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>,
    )
    expect(screen.queryByRole("menu")).not.toBeInTheDocument()
    fireEvent.contextMenu(screen.getByText("Рахунок № 12"), {
      clientX: 20,
      clientY: 20,
    })
    const menu = await screen.findByRole("menu", { name: "Дії з рахунком" })
    expect(menu).toBeInTheDocument()
    expect(screen.getByRole("menuitem", { name: "Видалити" })).toHaveAttribute(
      "data-variant",
      "destructive",
    )
    await user.click(screen.getByRole("menuitem", { name: "Перейменувати" }))
    expect(onRename).toHaveBeenCalledOnce()
    expect(onDelete).not.toHaveBeenCalled()
    await vi.waitFor(() => {
      expect(screen.queryByRole("menu")).not.toBeInTheDocument()
    })
  })

  it("правий клік і дотик з порталу (відкрите «⋯» у рядку) меню рядка не відкривають", async () => {
    const onContextMenu = vi.fn()
    render(
      <ContextMenu>
        <ContextMenuTrigger onContextMenu={onContextMenu}>
          Рахунок № 13
          {createPortal(<span>Пункт меню «⋯»</span>, document.body)}
        </ContextMenuTrigger>
        <ContextMenuContent aria-label="Дії з рахунком">
          <ContextMenuItem>Відкрити</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>,
    )
    const fromPortal = screen.getByText("Пункт меню «⋯»")
    fireEvent.contextMenu(fromPortal, { clientX: 20, clientY: 20 })
    fireEvent.touchStart(fromPortal, {
      touches: [{ clientX: 20, clientY: 20 }],
    })
    await new Promise((resolve) => setTimeout(resolve, 600))
    expect(screen.queryByRole("menu")).not.toBeInTheDocument()
    // Свій обробник рядка викликається, як і раніше.
    expect(onContextMenu).toHaveBeenCalledOnce()
    fireEvent.contextMenu(screen.getByText(/Рахунок № 13/), {
      clientX: 20,
      clientY: 20,
    })
    expect(
      await screen.findByRole("menu", { name: "Дії з рахунком" }),
    ).toBeInTheDocument()
  })
})
