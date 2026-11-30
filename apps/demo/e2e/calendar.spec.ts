import { expect, test, type Page } from "@playwright/test"

import {
  USERS,
  expectNoA11yViolations,
  expectNoHorizontalScroll,
  openWith,
} from "./helpers"

/**
 * Календар (UI08, ADR-0105) на сторінці «Календар» демо: наради ресурсу `meetings`. Те, чого модульні тести не
 * бачать: місяць FullCalendar у справжньому браузері, перетягування мишею, «Перенести…» з клавіатури з
 * поверненням фокуса, конфлікт зі сценарію моків, лише перегляд, список на телефоні, axe.
 */
const PAGE = "/#/calendar"

/** Середа 02.12.2026, 10:00 у Києві: наради демо стоять відносно поточного тижня (з 30.11). */
const NOW = new Date("2026-12-02T08:00:00Z")

const event = (page: Page, id: string) =>
  page.locator(`[data-calendar-event="${id}"]`)
const day = (page: Page, date: string) =>
  page.locator(`[data-slot="calendar"] [data-date="${date}"]`)
const announcer = (page: Page) => page.locator("#erp-ui-announcer")
const toast = (page: Page, text: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text })

async function open(page: Page, user: string = USERS.sales) {
  await page.clock.setFixedTime(NOW)
  await openWith(page, {}, PAGE, { user })
  await expect(event(page, "meeting-2")).toBeVisible()
}

/** Меню події з клавіатури: фокус на подію, Enter. */
async function openMenu(page: Page, id: string) {
  await event(page, id).focus()
  await page.keyboard.press("Enter")
  const menu = page.getByRole("menu")
  await expect(menu).toBeVisible()
  return menu
}

/** Сценарій моків лише для ресурсу `meetings` (панель розробника). */
async function meetingsScenario(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: /^Моки:/ }).click()
  const panel = page.getByRole("dialog", { name: "Панель розробника" })
  await panel.getByRole("combobox", { name: "meetings", exact: true }).click()
  await page.getByRole("option", { name, exact: true }).click()
  await panel.getByRole("button", { name: "Закрити" }).click()
  await expect(panel).toBeHidden()
}

/** «Перенести…» з клавіатури на інший день, час той самий. */
async function moveByKeyboard(page: Page, id: string, date: string) {
  const menu = await openMenu(page, id)
  const move = menu.getByRole("menuitem", { name: "Перенести…" })
  await expect(move).toBeFocused()
  await move.press("Enter")
  const dialog = page.getByRole("dialog", { name: "Перенести подію" })
  const input = dialog.getByRole("textbox", { name: "Дата" })
  await expect(input).toBeFocused()
  await input.fill("")
  await input.pressSequentially(date)
  await input.press("Enter")
  await expect(dialog).toBeHidden()
}

test.describe("календар: широкий екран", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
  })

  test("місяць: легенда, ім'я на події, назва періоду в називному відмінку", async ({
    page,
  }) => {
    await open(page)
    const views = page.getByRole("group", { name: "Вигляд календаря" })
    await expect(views.getByRole("button", { name: "Місяць" })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
    // Велика літера — лише CSS (`first-letter`), текст — як у формата кіта.
    await expect(page.locator('[data-slot="calendar-toolbar"] h2')).toHaveText(
      "грудень 2026",
    )
    await expect(
      page.getByRole("list", { name: "Кольори людей" }).getByRole("listitem"),
    ).toHaveText([
      "Олена Коваль",
      "Іван Петренко",
      "Марта Шевчук",
      "Тарас Мельник",
    ])
    // Ім'я людини — у прихованому для очей блоці: Playwright рахує назву з CSS і ставить пробіл перед комою.
    await expect(event(page, "meeting-2")).toHaveAccessibleName(
      /^10:00 Дзвінок постачальнику\s*,\s*Іван Петренко$/,
    )
    await expectNoA11yViolations(page)
  })

  test("число дня в місяці — вид «День», панель іде за ним, «Місяць» повертає", async ({
    page,
  }) => {
    await open(page)
    const views = page.getByRole("group", { name: "Вигляд календаря" })
    await day(page, "2026-12-03")
      .getByRole("link", { name: /^Відкрити день/ })
      .click()
    // Точна назва: «День» без неї знаходить і «Тиждень».
    await expect(
      views.getByRole("button", { name: "День", exact: true }),
    ).toHaveAttribute("aria-pressed", "true")
    await expect(
      page.getByRole("button", { name: "Наступний день" }),
    ).toBeVisible()
    await views.getByRole("button", { name: "Місяць" }).click()
    await expect(views.getByRole("button", { name: "Місяць" })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
    await expect(page.locator('[data-slot="calendar-toolbar"] h2')).toHaveText(
      "грудень 2026",
    )
  })

  test("перетягування мишею: нарада на іншому дні, час той самий", async ({
    page,
  }) => {
    await open(page)
    await expect(day(page, "2026-12-01")).toContainText("Дзвінок постачальнику")
    const from = await event(page, "meeting-2").boundingBox()
    const to = await day(page, "2026-12-03").boundingBox()
    if (!from || !to) throw new Error("немає подій на сторінці")
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
      steps: 12,
    })
    await page.mouse.up()
    await expect(
      day(page, "2026-12-03").locator('[data-calendar-event="meeting-2"]'),
    ).toBeVisible()
    await expect(announcer(page)).toContainText(
      "«Дзвінок постачальнику» перенесено на",
    )
    await expect(event(page, "meeting-2")).toHaveAccessibleName(/^10:00 /)
  })

  test("«Перенести…» з клавіатури: нарада на новому дні, фокус знову на ній", async ({
    page,
  }) => {
    await open(page)
    // Escape у вікні — нарада на місці, фокус на ній: меню, що зникло, фокуса не забрало.
    const menu = await openMenu(page, "meeting-2")
    await menu.getByRole("menuitem", { name: "Перенести…" }).press("Enter")
    const dialog = page.getByRole("dialog", { name: "Перенести подію" })
    await expect(dialog.getByRole("textbox", { name: "Дата" })).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
    await expect(event(page, "meeting-2")).toBeFocused()

    await moveByKeyboard(page, "meeting-2", "04122026")
    await expect(
      day(page, "2026-12-04").locator('[data-calendar-event="meeting-2"]'),
    ).toBeVisible()
    await expect(event(page, "meeting-2")).toBeFocused()
    await expect(announcer(page)).toContainText(
      "«Дзвінок постачальнику» перенесено на",
    )
  })

  test("повтор серії й нарада, яку редагує колега: причина в меню, «Перенести…» немає", async ({
    page,
  }) => {
    await open(page)
    let menu = await openMenu(page, "planning-8")
    await expect(menu.getByRole("menuitem")).toHaveText([
      "Подія повторюється: змініть її у формі",
    ])
    await page.keyboard.press("Escape")
    await expect(event(page, "planning-8")).toBeFocused()
    menu = await openMenu(page, "meeting-4")
    await expect(menu.getByRole("menuitem")).toHaveText([
      "Подію зараз редагує Тарас Мельник",
    ])
  })

  test("конфлікт: нарада лишається на місці з поясненням", async ({ page }) => {
    await open(page)
    await meetingsScenario(page, "Конфлікт збереження")
    await moveByKeyboard(page, "meeting-2", "04122026")
    await expect(toast(page, /щойно змінив інший користувач/)).toBeVisible()
    await expect(
      day(page, "2026-12-01").locator('[data-calendar-event="meeting-2"]'),
    ).toBeVisible()
  })

  test("керівник відділу: лише перегляд, у меню причина", async ({ page }) => {
    await open(page, USERS.lead)
    const menu = await openMenu(page, "meeting-2")
    await expect(menu.getByRole("menuitem")).toHaveText([
      "Переносити наради може менеджер чи бухгалтер",
    ])
  })
})

test("телефон: список тижня й день, без горизонтальної прокрутки", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  const views = page.getByRole("group", { name: "Вигляд календаря" })
  await expect(views.getByRole("button")).toHaveText(["Список", "День"])
  await expect(views.getByRole("button", { name: "Список" })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await expect(event(page, "meeting-3")).toHaveAccessibleName(
    /^14:00–15:30 Демо для клієнта\s*,\s*Марта Шевчук$/,
  )
  await expectNoHorizontalScroll(page)
  await expectNoA11yViolations(page)

  await views.getByRole("button", { name: "День", exact: true }).click()
  await expect(page.locator('[data-slot="calendar-toolbar"] h2')).toHaveText(
    "2 грудня 2026",
  )
  await expect(event(page, "meeting-3")).toBeVisible()
  await expectNoHorizontalScroll(page)
})
