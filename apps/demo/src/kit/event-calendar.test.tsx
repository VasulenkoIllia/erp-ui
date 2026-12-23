import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import {
  EventCalendar,
  preloadEventCalendar,
} from "@/registry/erp/event-calendar"
import type {
  CalendarEvent,
  CalendarMove,
  CalendarRange,
} from "@/registry/lib/calendar-events"
import { addDays, instantIn, isoWeekday, todayIn } from "@/registry/lib/dates"
import { formatDate, formatDateRange } from "@/registry/lib/format-core"
import { whenI18nReady } from "@/registry/lib/i18n"

import { createDemoI18n } from "@/i18n"
import { waitForDialogFocus } from "@/test/dialog-focus"

/** Крок UI08 (ADR-0105): календар — види за шириною, легенда, меню події й «Перенести…» з клавіатури. */

const KYIV = "Europe/Kyiv"
const TODAY = todayIn(KYIV)
const PEOPLE = [
  { id: "u-1", name: "Олена Коваль" },
  { id: "u-2", name: "Іван Петренко" },
]

const at = (time: string) => instantIn(TODAY, time, KYIV).toISOString()

const EVENTS: CalendarEvent[] = [
  {
    id: "e-1",
    title: "Нарада",
    start: at("10:00"),
    end: at("11:00"),
    personId: "u-1",
    href: "#/meetings/e-1",
  },
  {
    id: "e-2",
    title: "Планування",
    start: at("12:00"),
    end: at("12:30"),
    personId: "u-2",
    moveReason: "Подія повторюється: змініть її у формі",
  },
]

let width = 1200

// Чанк FullCalendar вантажиться довше за очікування findBy: заздалегідь, як на сторінці.
beforeAll(async () => {
  await preloadEventCalendar()
})

beforeEach(() => {
  width = 1200
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
    () => width,
  )
})

afterEach(() => {
  vi.restoreAllMocks()
})

function renderCalendar({
  onMove,
  onRangeChange = vi.fn(),
}: {
  onMove?: (event: CalendarEvent, move: CalendarMove) => void
  onRangeChange?: (range: CalendarRange) => void
} = {}) {
  return render(
    <EventCalendar
      label="Наради"
      events={EVENTS}
      people={PEOPLE}
      timeZone={KYIV}
      onRangeChange={onRangeChange}
      onMove={onMove}
    />,
  )
}

const event = (id: string) =>
  document.querySelector<HTMLElement>(`[data-calendar-event="${id}"]`)

async function openMenu(id: string) {
  const user = userEvent.setup()
  await waitFor(() => {
    expect(event(id)).not.toBeNull()
  })
  event(id)?.focus()
  await user.keyboard("{Enter}")
  return { user, menu: await screen.findByRole("menu") }
}

describe("EventCalendar", () => {
  it("широкий: чотири види, на старті місяць, легенда людей, період з понеділка", async () => {
    const onRangeChange = vi.fn()
    renderCalendar({ onRangeChange })
    const views = await screen.findByRole("group", {
      name: "Вигляд календаря",
    })
    expect(
      within(views)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Місяць", "Тиждень", "День", "Список"])
    expect(
      within(views).getByRole("button", { name: "Місяць" }),
    ).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      formatDate(TODAY, "monthYear", "uk"),
    )
    expect(
      within(screen.getByRole("list", { name: "Кольори людей" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Олена Коваль", "Іван Петренко"])
    await waitFor(() => {
      expect(onRangeChange).toHaveBeenCalled()
    })
    const range = onRangeChange.mock.lastCall?.[0] as CalendarRange
    expect(isoWeekday(todayIn(KYIV, new Date(range.start)))).toBe(1)
    // Ті самі межі днями в поясі календаря: для полів-дат (термін задачі).
    expect(range.startDate).toBe(todayIn(KYIV, new Date(range.start)))
    expect(range.endDate).toBe(todayIn(KYIV, new Date(range.end)))
  })

  it("«Наступний місяць» — новий період власнику, «Сьогодні» повертає", async () => {
    const user = userEvent.setup()
    const onRangeChange = vi.fn()
    renderCalendar({ onRangeChange })
    const today = await screen.findByRole("button", { name: "Сьогодні" })
    expect(today).toHaveAttribute("aria-disabled", "true")
    await waitFor(() => {
      expect(onRangeChange).toHaveBeenCalled()
    })
    const first = onRangeChange.mock.lastCall?.[0] as CalendarRange
    await user.click(screen.getByRole("button", { name: "Наступний місяць" }))
    const nextMonth = addDays(TODAY.slice(0, 8) + "01", 31).slice(0, 8) + "01"
    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
        formatDate(nextMonth, "monthYear", "uk"),
      )
    })
    const next = onRangeChange.mock.lastCall?.[0] as CalendarRange
    expect(next.start > first.start).toBe(true)
    expect(today).toHaveAttribute("aria-disabled", "false")
    await user.click(today)
    await waitFor(() => {
      expect(onRangeChange.mock.lastCall?.[0]).toEqual(first)
    })
  })

  it("вузький: список і день, на старті список тижня з іменем на події", async () => {
    width = 300
    renderCalendar()
    const views = await screen.findByRole("group", {
      name: "Вигляд календаря",
    })
    expect(
      within(views)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Список", "День"])
    await waitFor(() => {
      expect(event("e-1")).toHaveAccessibleName(
        "10:00–11:00 Нарада, Олена Коваль",
      )
    })
    const monday = addDays(TODAY, 1 - isoWeekday(TODAY))
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      formatDateRange(monday, addDays(monday, 6), "long", "uk"),
    )
  })

  it.each([
    ["uk", "Вигляд календаря", "Події дня", "Події з часом"],
    ["en", "Calendar view", "Events of the day", "Timed events"],
    ["ru", "Вид календаря", "События дня", "События со временем"],
    ["de", "Kalenderansicht", "Termine des Tages", "Termine mit Uhrzeit"],
  ] as const)(
    "%s: список подій дня й рядки з часом названо мовою інтерфейсу, а не англійською FullCalendar",
    async (language, viewsLabel, dayEvents, timed) => {
      await whenI18nReady(createDemoI18n(language))
      width = 300
      const user = userEvent.setup()
      renderCalendar()
      expect(
        (await screen.findAllByRole("list", { name: dayEvents })).length,
      ).toBeGreaterThan(0)
      const views = screen.getByRole("group", { name: viewsLabel })
      const [, day] = within(views).getAllByRole("button")
      if (day) await user.click(day)
      expect(
        await screen.findByRole("rowheader", { name: timed }),
      ).toBeInTheDocument()
    },
  )

  it("Enter на події — меню з фокусом на першому пункті; «Перенести…» — дата й час, тривалість та сама", async () => {
    width = 300
    const onMove = vi.fn()
    renderCalendar({ onMove })
    const { user, menu } = await openMenu("e-1")
    await waitFor(() => {
      expect(
        within(menu).getByRole("menuitem", { name: "Відкрити" }),
      ).toHaveFocus()
    })
    within(menu).getByRole("menuitem", { name: "Перенести…" }).focus()
    await user.keyboard("{Enter}")

    await waitForDialogFocus()
    const dialog = screen.getByRole("dialog", { name: "Перенести подію" })
    const time = within(dialog).getByRole("textbox", { name: "Час" })
    expect(time).toHaveValue("10:00")
    await user.clear(time)
    await user.type(time, "1430")
    await user.click(within(dialog).getByRole("button", { name: "Перенести" }))

    expect(onMove).toHaveBeenCalledWith(
      expect.objectContaining({ id: "e-1" }),
      { start: at("14:30"), end: at("15:30"), allDay: false },
    )
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull()
    })
    await waitFor(() => {
      expect(event("e-1")).toHaveFocus()
    })
  })

  it("«Перенести…» без дати — помилка біля поля, подія на місці", async () => {
    width = 300
    const onMove = vi.fn()
    renderCalendar({ onMove })
    const { user, menu } = await openMenu("e-1")
    within(menu).getByRole("menuitem", { name: "Перенести…" }).focus()
    await user.keyboard("{Enter}")
    await waitForDialogFocus()
    const dialog = screen.getByRole("dialog", { name: "Перенести подію" })
    const date = within(dialog).getByRole("textbox", { name: "Дата" })
    await user.clear(date)
    await user.click(within(dialog).getByRole("button", { name: "Перенести" }))
    await waitFor(() => {
      expect(date).toHaveAccessibleDescription("Заповніть це поле")
    })
    expect(onMove).not.toHaveBeenCalled()
    expect(dialog).toBeInTheDocument()
  })

  it("причина в меню замість «Перенести…»", async () => {
    width = 300
    renderCalendar({ onMove: vi.fn() })
    const { menu } = await openMenu("e-2")
    const reason = within(menu).getByRole("menuitem", {
      name: "Подія повторюється: змініть її у формі",
    })
    expect(reason).toHaveAttribute("aria-disabled", "true")
    expect(
      within(menu).queryByRole("menuitem", { name: "Перенести…" }),
    ).toBeNull()
  })

  it("без onMove — лише перегляд: у меню тільки «Відкрити»", async () => {
    width = 300
    renderCalendar()
    const { menu } = await openMenu("e-1")
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Відкрити"])
    expect(
      within(menu).getByRole("menuitem", { name: "Відкрити" }),
    ).toHaveAttribute("href", "#/meetings/e-1")
  })

  it("небезпечна адреса — без «Відкрити», без onMove меню немає", async () => {
    width = 300
    const user = userEvent.setup()
    render(
      <EventCalendar
        label="Наради"
        events={[{ ...EVENTS[0], href: "javascript:alert(1)" }]}
        people={PEOPLE}
        timeZone={KYIV}
        onRangeChange={vi.fn()}
      />,
    )
    await waitFor(() => {
      expect(event("e-1")).not.toBeNull()
    })
    expect(event("e-1")).not.toHaveAttribute("aria-haspopup")
    event("e-1")?.focus()
    await user.keyboard("{Enter}")
    expect(screen.queryByRole("menu")).toBeNull()
  })

  it("без onMove і без адреси меню немає", async () => {
    width = 300
    const user = userEvent.setup()
    renderCalendar()
    await waitFor(() => {
      expect(event("e-2")).not.toBeNull()
    })
    expect(event("e-2")).not.toHaveAttribute("aria-haspopup")
    event("e-2")?.focus()
    await user.keyboard("{Enter}")
    expect(screen.queryByRole("menu")).toBeNull()
  })

  it("«Створити»: сьогодні, в іншому місяці — перше число; дату чути в назві кнопки (ADR-0122)", async () => {
    const user = userEvent.setup()
    const onCreate = vi.fn()
    render(
      <EventCalendar
        label="Наради"
        events={EVENTS}
        timeZone={KYIV}
        onRangeChange={vi.fn()}
        onCreate={onCreate}
        createLabel="Нова нарада"
      />,
    )
    const create = await screen.findByRole("button", { name: /^Нова нарада/ })
    expect(create).toHaveAccessibleName(
      `Нова нарада, ${formatDate(TODAY, "long", "uk")}`,
    )
    await user.click(create)
    expect(onCreate).toHaveBeenLastCalledWith({
      date: TODAY,
      time: "",
      allDay: false,
    })
    await user.click(screen.getByRole("button", { name: "Наступний місяць" }))
    const nextMonth = addDays(TODAY.slice(0, 8) + "01", 31).slice(0, 8) + "01"
    await waitFor(() => {
      expect(create).toHaveAccessibleName(
        `Нова нарада, ${formatDate(nextMonth, "long", "uk")}`,
      )
    })
    await user.click(create)
    expect(onCreate).toHaveBeenLastCalledWith({
      date: nextMonth,
      time: "",
      allDay: false,
    })
    expect(create).toHaveFocus()
  })

  it("без onCreate кнопки немає; без права — неактивна з причиною (ADR-0122)", async () => {
    const user = userEvent.setup()
    const onCreate = vi.fn()
    const calendar = (denied?: string) => (
      <EventCalendar
        label="Наради"
        events={EVENTS}
        timeZone={KYIV}
        onRangeChange={vi.fn()}
        {...(denied ? { onCreate, createDenied: denied } : {})}
      />
    )
    const { rerender } = render(calendar())
    await screen.findByRole("button", { name: "Сьогодні" })
    expect(screen.queryByRole("button", { name: /^Створити/ })).toBeNull()

    rerender(calendar("Створює керівник"))
    const create = await screen.findByRole("button", { name: "Створити" })
    expect(create).toHaveAccessibleDescription("Створює керівник")
    await user.click(create)
    expect(onCreate).not.toHaveBeenCalled()
  })
})
