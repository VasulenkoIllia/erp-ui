import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PalettePicker } from "@/registry/erp/palette-picker"
import {
  ProjectPalette,
  type ProjectPaletteProps,
} from "@/registry/erp/project-palette"
import { UserMenu } from "@/registry/erp/user-menu"
import { useProjectPalette } from "@/registry/hooks/use-project-palette"
import {
  APPEARANCE_STORAGE_KEY,
  getAppearance,
  getChosenAppearance,
  getProjectPalette,
  initAppearance,
  previewPalette,
  PROJECT_PALETTE_STORAGE_KEY,
  resetAppearance,
  setAppearance,
  setBrandAppearance,
  setProjectPalette,
  subscribeAppearance,
} from "@/registry/lib/appearance"
import { markReauthCancelled } from "@/registry/lib/auth-failure"
import { TooltipProvider } from "@/registry/ui/tooltip"

/** Палітра проекту для свого сервера (ADR-0121): шар вигляду, розділ адміністратора, «Як у проекті» в меню. */

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const shown = () => document.documentElement.dataset.palette
const remembered = () => localStorage.getItem(PROJECT_PALETTE_STORAGE_KEY)

beforeEach(() => {
  localStorage.clear()
  setBrandAppearance(null)
  initAppearance()
  vi.mocked(toast.success).mockClear()
  vi.mocked(toast.error).mockClear()
})

describe("палітра проекту в lib/appearance", () => {
  it("сильніша за бренд, слабша за обране людиною; у вподобання людини не потрапляє", () => {
    setBrandAppearance({ palette: "indigo" })
    setProjectPalette("teal")
    expect(shown()).toBe("teal")
    expect(getChosenAppearance()).toEqual({})
    expect(localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBeNull()

    setAppearance({ palette: "graphite" })
    setProjectPalette("terracotta")
    expect(shown()).toBe("graphite")
    expect(getProjectPalette()).toBe("terracotta")

    resetAppearance("palette")
    expect(shown()).toBe("terracotta")
    expect(localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe("{}")
  })

  it("наступне відкриття малює запам'ятовану палітру ще до відповіді сервера", () => {
    setProjectPalette("teal")
    document.documentElement.dataset.palette = ""
    initAppearance()
    expect(shown()).toBe("teal")
  })

  it("сервер каже «не обирали» — запам'ятоване забувається, діє типова проекту", () => {
    initAppearance({ ...getAppearance(), palette: "indigo" })
    setProjectPalette("teal")
    setProjectPalette(null)
    expect(shown()).toBe("indigo")
    expect(remembered()).toBeNull()
  })

  it("невідома назва з сервера — типова палітра й рядок у консолі, зіпсоване сховище не шкодить", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    setProjectPalette("teal")
    setProjectPalette("ocean")
    expect(shown()).toBe("sapphire")
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'erp-ui: unknown project palette "ocean"',
    )
    localStorage.setItem(PROJECT_PALETTE_STORAGE_KEY, "ocean")
    initAppearance()
    expect(shown()).toBe("sapphire")
    warn.mockRestore()
  })

  it("примірку видно на сторінці, але не у вподобаннях", () => {
    const listener = vi.fn()
    const unsubscribe = subscribeAppearance(listener)
    previewPalette("teal")
    expect(shown()).toBe("teal")
    expect(getAppearance().palette).toBe("sapphire")
    expect(listener).not.toHaveBeenCalled()
    setAppearance({ theme: "dark" })
    expect(shown()).toBe("teal")
    previewPalette(null)
    expect(shown()).toBe("sapphire")
    unsubscribe()
  })

  it("бренд прийшов пізніше, а в людини своя палітра — підписники однаково знають нову палітру для всіх", () => {
    setAppearance({ palette: "graphite" })
    const listener = vi.fn()
    const unsubscribe = subscribeAppearance(listener)
    setBrandAppearance({ palette: "indigo" })
    expect(getProjectPalette()).toBe("indigo")
    expect(listener).toHaveBeenCalledOnce()
    unsubscribe()
  })
})

describe("useProjectPalette", () => {
  function Root({ palette }: { palette: string | null | undefined }) {
    useProjectPalette(palette)
    return null
  }

  it("поки налаштування вантажаться, лишає запам'ятоване; далі — палітра з сервера", () => {
    localStorage.setItem(PROJECT_PALETTE_STORAGE_KEY, "teal")
    initAppearance()
    const { rerender } = render(<Root palette={undefined} />)
    expect(shown()).toBe("teal")
    rerender(<Root palette="indigo" />)
    expect(shown()).toBe("indigo")
    expect(remembered()).toBe("indigo")
    rerender(<Root palette={null} />)
    expect(shown()).toBe("sapphire")
  })
})

const radio = (name: string) => screen.getByRole("radio", { name })
const button = (name: string) => screen.getByRole("button", { name })

describe("ProjectPalette", () => {
  const save = vi.fn<ProjectPaletteProps["onSave"]>()
  beforeEach(() => {
    save.mockReset().mockResolvedValue(undefined)
  })
  const section = (props: Partial<ProjectPaletteProps> = {}) => (
    <TooltipProvider>
      <ProjectPalette value="sapphire" onSave={save} {...props} />
    </TooltipProvider>
  )

  it("вибір видно лише на цій сторінці, «Скасувати» й перехід повертають, як було", async () => {
    const user = userEvent.setup()
    const { unmount } = render(section())
    await user.click(radio("Бірюза"))
    expect(shown()).toBe("teal")
    expect(remembered()).toBe("sapphire")
    expect(screen.getByRole("status")).toHaveTextContent(
      "Поки що так бачите лише ви.",
    )

    await user.click(button("Скасувати"))
    expect(shown()).toBe("sapphire")
    expect(radio("Сапфір")).toBeChecked()
    expect(radio("Сапфір")).toHaveFocus()
    expect(screen.queryByRole("button", { name: "Скасувати" })).toBeNull()

    await user.click(radio("Теракота"))
    expect(shown()).toBe("terracotta")
    unmount()
    expect(shown()).toBe("sapphire")
    expect(save).not.toHaveBeenCalled()
  })

  it("зберігає для всіх: зайнята кнопка без повтору, далі палітра діє й запам'ятовується", async () => {
    let done: () => void = () => undefined
    save.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          done = resolve
        }),
    )
    const user = userEvent.setup()
    render(section())
    await user.click(radio("Бірюза"))
    await user.click(button("Зберегти для всіх"))
    await user.click(button("Зберегти для всіх"))
    expect(save).toHaveBeenCalledExactlyOnceWith("teal")
    expect(button("Зберегти для всіх")).toHaveAttribute("aria-disabled", "true")
    act(() => {
      done()
    })
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith("Палітру проекту збережено")
    })
    expect(getProjectPalette()).toBe("teal")
    expect(remembered()).toBe("teal")
    expect(radio("Бірюза")).toBeChecked()
    expect(button("Зберегти для всіх")).toHaveFocus()
    expect(screen.getByRole("status")).toBeEmptyDOMElement()
  })

  it("обрали іншу, поки сервер відповідав, — вона лишається незбереженою", async () => {
    let done: () => void = () => undefined
    save.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          done = resolve
        }),
    )
    const user = userEvent.setup()
    render(section())
    await user.click(radio("Бірюза"))
    await user.click(button("Зберегти для всіх"))
    await user.click(radio("Індиго"))
    act(() => {
      done()
    })
    await waitFor(() => {
      expect(getProjectPalette()).toBe("teal")
    })
    expect(radio("Індиго")).toBeChecked()
    expect(shown()).toBe("indigo")
    expect(button("Скасувати")).toBeEnabled()
  })

  it("відмова: причина словами, вибір і примірка лишаються, палітра проекту — стара", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined)
    save
      .mockResolvedValueOnce({ kind: "message", message: "Раз на добу" })
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    const user = userEvent.setup()
    render(section())
    await user.click(radio("Бірюза"))
    await user.click(button("Зберегти для всіх"))
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Не вдалося зберегти: Раз на добу",
    )
    expect(radio("Бірюза")).toBeChecked()
    expect(shown()).toBe("teal")
    expect(getProjectPalette()).toBe("sapphire")
    expect(remembered()).toBe("sapphire")

    await user.click(button("Зберегти для всіх"))
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("з'єднання")
    })
    expect(toast.success).not.toHaveBeenCalled()
    log.mockRestore()
  })

  it("в адміністратора своя палітра: пояснення й повернення до палітри проекту лише за його кліком", async () => {
    setAppearance({ palette: "graphite" })
    const user = userEvent.setup()
    render(section())
    expect(screen.getByText(/У вас своя палітра: Графіт\./)).toBeInTheDocument()
    await user.click(radio("Бірюза"))
    await user.click(button("Зберегти для всіх"))
    await waitFor(() => {
      expect(getProjectPalette()).toBe("teal")
    })
    expect(shown()).toBe("graphite")
    expect(getChosenAppearance()).toEqual({ palette: "graphite" })

    await user.click(button("Показувати мені палітру проекту"))
    expect(shown()).toBe("teal")
    expect(getChosenAppearance()).toEqual({})
    expect(screen.queryByText(/У вас своя палітра/)).toBeNull()
    expect(radio("Бірюза")).toHaveFocus()
  })

  it("чинну палітру змінив хтось інший — розділ показує нову, а не вибір, від якого відмовились", async () => {
    setAppearance({ palette: "graphite" })
    const user = userEvent.setup()
    const { rerender } = render(section())
    await user.click(radio("Бірюза"))
    await user.click(radio("Сапфір"))
    rerender(section({ value: "indigo" }))
    expect(radio("Індиго")).toBeChecked()
    expect(shown()).toBe("graphite")
    expect(screen.queryByRole("button", { name: "Скасувати" })).toBeNull()
  })

  it("посеред примірки обрали палітру собі — видно її, незбережений вибір скинуто", async () => {
    const user = userEvent.setup()
    render(section())
    await user.click(radio("Бірюза"))
    act(() => {
      setAppearance({ palette: "indigo" })
    })
    expect(shown()).toBe("indigo")
    expect(radio("Сапфір")).toBeChecked()
    expect(screen.getByRole("status")).toBeEmptyDOMElement()
    await user.click(radio("Бірюза"))
    expect(shown()).toBe("teal")
  })

  it("скасоване підтвердження паролем — не збережено й не збій", async () => {
    const cancelled = new Error("cancelled")
    markReauthCancelled(cancelled)
    save.mockRejectedValueOnce(cancelled)
    const user = userEvent.setup()
    render(section())
    await user.click(radio("Бірюза"))
    await user.click(button("Зберегти для всіх"))
    await waitFor(() => {
      expect(button("Зберегти для всіх")).not.toHaveAttribute(
        "aria-disabled",
        "true",
      )
    })
    expect(getProjectPalette()).toBe("sapphire")
    expect(button("Скасувати")).toBeEnabled()
    expect(screen.queryByRole("alert")).toBeNull()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("стара відмова зникає з іншим вибором; відмову після переходу зі сторінки каже сповіщення", async () => {
    let fail: () => void = () => undefined
    save.mockResolvedValueOnce({ kind: "server" }).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          fail = () => {
            resolve({ kind: "message", message: "Раз на добу" })
          }
        }),
    )
    const user = userEvent.setup()
    const { unmount } = render(section())
    await user.click(radio("Бірюза"))
    await user.click(button("Зберегти для всіх"))
    await screen.findByRole("alert")
    await user.click(radio("Індиго"))
    expect(screen.queryByRole("alert")).toBeNull()

    await user.click(button("Зберегти для всіх"))
    unmount()
    fail()
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        "Не вдалося зберегти: Раз на добу",
      )
    })
    expect(shown()).toBe("sapphire")
  })

  it("без права: вибір лише для читання, «Зберегти» неактивна з причиною", async () => {
    const user = userEvent.setup()
    render(section({ value: "teal", deniedReason: "Лише адміністратор" }))
    await user.click(radio("Індиго"))
    expect(radio("Бірюза")).toBeChecked()
    expect(shown()).toBe("teal")
    expect(button("Зберегти для всіх")).toHaveAccessibleDescription(
      "Лише адміністратор",
    )
    await user.click(button("Зберегти для всіх"))
    expect(save).not.toHaveBeenCalled()
  })

  it("вантажиться, не завантажилось із повтором; ще не обирали — вибрано типову", async () => {
    const retry = vi.fn()
    const user = userEvent.setup()
    const { rerender } = render(section({ value: undefined }))
    expect(screen.getByRole("status", { name: /Завантаж/ })).toBeVisible()
    expect(screen.queryByRole("radiogroup")).toBeNull()

    rerender(section({ value: undefined, isError: true, onRetry: retry }))
    await user.click(button("Спробувати ще"))
    expect(retry).toHaveBeenCalledOnce()

    rerender(section({ value: null }))
    expect(radio("Сапфір")).toBeChecked()
    await user.click(button("Зберегти для всіх"))
    expect(save).toHaveBeenCalledExactlyOnceWith("sapphire")
  })
})

describe("PalettePicker", () => {
  it("стрілками між палітрами, назва — з тексту плитки; скасований вибір не лишається", async () => {
    const onValueChange = vi.fn()
    const user = userEvent.setup()
    render(<PalettePicker aria-label="Палітра" onValueChange={onValueChange} />)
    expect(
      within(screen.getByRole("radiogroup", { name: "Палітра" }))
        .getAllByRole("radio")
        .map((item) => item.textContent),
    ).toEqual(["Сапфір", "Графіт", "Індиго", "Бірюза", "Теракота"])
    await user.click(radio("Сапфір"))
    await user.keyboard("{ArrowRight}")
    expect(radio("Графіт")).toBeChecked()
    expect(onValueChange).toHaveBeenLastCalledWith(
      "graphite",
      expect.anything(),
    )
    // Вибір сам нічого не застосовує.
    expect(shown()).toBe("sapphire")
  })
})

describe("PalettePicker: зупинка Tab", () => {
  it("значення змінилось після появи — Tab заходить на вибрану палітру", async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <PalettePicker aria-label="Палітра" value="sapphire" />,
    )
    rerender(<PalettePicker aria-label="Палітра" value="teal" />)
    await user.tab()
    expect(radio("Бірюза")).toHaveFocus()
    rerender(<PalettePicker aria-label="Палітра" value={null} />)
    expect(
      screen.getAllByRole("radio").filter((item) => item.tabIndex === 0),
    ).toHaveLength(1)
  })
})

describe("UserMenu: «Як у проекті»", () => {
  const USER = { name: "Леся Гончар" }
  const openPalettes = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole("button", { name: /Меню користувача/ }))
    await user.click(await screen.findByRole("menuitem", { name: /Палітра/ }))
    return screen.findByRole("menuitemradio", { name: "Графіт" })
  }

  it("людина повертається від своєї палітри до палітри проекту", async () => {
    setProjectPalette("teal")
    setAppearance({ palette: "graphite" })
    const user = userEvent.setup()
    render(<UserMenu user={USER} showProjectPalette />)
    const graphite = await openPalettes(user)
    expect(graphite).toBeChecked()
    // Підменю відкривається з `pointer-events: none`, тож вибір — клавіатурою, коли фокус уже в ньому.
    await user.keyboard("{ArrowRight}")
    await waitFor(() => {
      expect(graphite.closest('[role="menu"]')).toContainElement(
        document.activeElement as HTMLElement,
      )
    })
    await user.keyboard("{Home}{Enter}")
    expect(shown()).toBe("teal")
    expect(getChosenAppearance()).toEqual({})
    expect(
      screen.getByRole("menuitemradio", { name: "Як у проекті" }),
    ).toBeChecked()
  })

  it("без showProjectPalette меню таке саме, як було", async () => {
    setProjectPalette("teal")
    const user = userEvent.setup()
    render(<UserMenu user={USER} />)
    await openPalettes(user)
    expect(screen.queryByText("Як у проекті")).toBeNull()
    expect(screen.getByRole("menuitemradio", { name: "Бірюза" })).toBeChecked()
  })
})
