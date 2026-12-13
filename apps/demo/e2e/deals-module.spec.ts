import { expect, test, type Page } from "@playwright/test"

import {
  USERS,
  expectNoA11yViolations,
  expectNoHorizontalScroll,
  openWith,
} from "./helpers"

/**
 * Крок B2a (ADR-0116): модуль B2 «Ліди й угоди» на моках демо. Воронка угод дошкою: перенесення зберігає стадію
 * на сервері, 409 показує порівняння з «Перемістити в «…»» і «Залишити як є»; форма угоди з сумою у валюті
 * компанії; ліди — менеджерові лише свої; картка ліда з телефоном і поштою; видалення в кошик; телефон,
 * темна тема, axe. Засів — `src/mocks/deals.ts`: «Сайт для мережі кав'ярень» — `deal-001` (стадія «Нова»,
 * Олена), «Андрій Мельник» — `lead-001` (сайт, з телефоном і поштою); ліди Івана — «Ірина Бондар», «Максим
 * Лисенко», «Юлія Марченко».
 */
const DEALS = "/#/m/B2/deals"
const LEADS = "/#/m/B2/leads"
const CAFE = "Сайт для мережі кав'ярень"
const CAFE_PAGE = `${DEALS}/deal-001`

const cardsIn = (page: Page, column: string) =>
  page.locator(`[data-kanban-cards="${column}"] [data-kanban-card]`)
const announcer = (page: Page) => page.locator("#erp-ui-announcer")
const toast = (page: Page, text: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text }).last()
const heading = (page: Page) => page.getByRole("heading", { level: 1 })
const cafeMenu = (page: Page) =>
  page.getByRole("button", { name: `Дії: ${CAFE}`, exact: true })

async function dealsScenario(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: /^Моки:/ }).click()
  const panel = page.getByRole("dialog", { name: "Панель розробника" })
  await panel.getByRole("combobox", { name: "deals", exact: true }).click()
  await page.getByRole("option", { name, exact: true }).click()
  await panel.getByRole("button", { name: "Закрити" }).click()
  await expect(panel).toBeHidden()
}

test.describe("B2: воронка угод", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openWith(page, {}, DEALS)
    await expect(cardsIn(page, "new").first()).toBeVisible()
  })

  test("«Відкриті» — три відкриті стадії; «Усі» — ще «Виграно» й «Програно» згорнутими", async ({
    page,
  }) => {
    await expect(page.locator("[data-kanban-column]")).toHaveCount(3)
    await page.getByRole("tab", { name: /^Усі/ }).click()
    await expect(page.locator("[data-kanban-column]")).toHaveCount(5)
    await expect(page.locator("[data-kanban-cards]")).toHaveCount(3)
    await expect(page.locator('[data-kanban-toggle="won"]')).toBeVisible()
    await expect(page.locator('[data-kanban-toggle="lost"]')).toBeVisible()
  })

  test("«Перемістити в…»: стадія зберігається — картка угоди показує нову", async ({
    page,
  }) => {
    await cafeMenu(page).click()
    await page.getByRole("menuitemradio", { name: "Переговори" }).click()
    await expect(
      cardsIn(page, "negotiation").filter({ hasText: CAFE }),
    ).toHaveCount(1)
    await expect(announcer(page)).toContainText(
      `«${CAFE}» тепер у колонці «Переговори»`,
    )
    // Картка угоди читає запис із сервера наново: стадія там уже нова.
    await cardsIn(page, "negotiation")
      .getByRole("link", { name: CAFE, exact: true })
      .click()
    await expect(heading(page)).toHaveText(CAFE)
    await expect(
      page.getByRole("main").getByText("Переговори", { exact: true }).first(),
    ).toBeVisible()
  })

  test("конфлікт: порівняння стадій, «Перемістити в «…»» переносить з новою версією", async ({
    page,
  }) => {
    await dealsScenario(page, "Конфлікт збереження")
    await cafeMenu(page).click()
    await page.getByRole("menuitemradio", { name: "Пропозиція" }).click()
    const dialog = page.getByRole("dialog", {
      name: "Картку змінив інший користувач",
    })
    await expect(
      dialog.getByRole("row").filter({ hasText: "Стадія" }),
    ).toContainText(/Пропозиція.*Нова/)
    await expectNoA11yViolations(page)
    await dialog
      .getByRole("button", { name: "Перемістити в «Пропозиція»" })
      .click()
    await expect(dialog).toBeHidden()
    await expect(
      cardsIn(page, "proposal").filter({ hasText: CAFE }),
    ).toHaveCount(1)
    await expect(cafeMenu(page)).toBeFocused()
  })

  test("конфлікт: «Залишити як є» — картка на місці, фокус на ній", async ({
    page,
  }) => {
    await dealsScenario(page, "Конфлікт збереження")
    await cafeMenu(page).click()
    await page.getByRole("menuitemradio", { name: "Пропозиція" }).click()
    const dialog = page.getByRole("dialog", {
      name: "Картку змінив інший користувач",
    })
    await dialog.getByRole("button", { name: "Залишити як є" }).click()
    await expect(dialog).toBeHidden()
    await expect(cardsIn(page, "new").filter({ hasText: CAFE })).toHaveCount(1)
    await expect(cafeMenu(page)).toBeFocused()
  })
})

test.describe("B2: форма, ліди й кошик", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("нова угода з сумою: картка угоди, сума у валюті компанії", async ({
    page,
  }) => {
    await openWith(page, {}, DEALS)
    await page.getByRole("button", { name: "Створити угоду" }).click()
    const form = page.getByRole("dialog", { name: "Нова угода" })
    await form
      .getByRole("textbox", { name: "Назва", exact: true })
      .fill("Сайт для пекарні")
    await form.getByRole("textbox", { name: "Сума", exact: true }).fill("15000")
    await form.getByRole("button", { name: "Створити", exact: true }).click()
    await expect(toast(page, "Угоду створено: Сайт для пекарні")).toBeVisible()
    await expect(heading(page)).toHaveText("Сайт для пекарні")
    await expect(page.getByRole("main")).toContainText(/15\s000/)
  })

  test("менеджер бачить лише свої ліди", async ({ page }) => {
    await openWith(page, {}, `${LEADS}?tab=all`, { user: USERS.sales })
    const rows = page
      .getByRole("grid", { name: "Ліди" })
      .getByRole("row")
      .filter({ has: page.getByRole("gridcell") })
    await expect(rows).toHaveCount(3)
    for (const name of ["Ірина Бондар", "Максим Лисенко", "Юлія Марченко"])
      await expect(rows.filter({ hasText: name })).toHaveCount(1)
  })

  test("картка ліда: телефон і пошта — посиланнями, джерело словом", async ({
    page,
  }) => {
    await openWith(page, {}, `${LEADS}/lead-001`)
    const main = page.getByRole("main")
    await expect(heading(page)).toHaveText("Андрій Мельник")
    await expect(main.locator('a[href^="tel:+38067"]')).toBeVisible()
    await expect(
      main.getByRole("link", { name: "lead1@client.example" }),
    ).toHaveAttribute("href", "mailto:lead1@client.example")
    await expect(main.getByText("Сайт", { exact: true })).toBeVisible()
  })

  test("видалена угода — у кошику угод", async ({ page }) => {
    await openWith(page, {}, CAFE_PAGE)
    await page.getByRole("button", { name: "Видалити", exact: true }).click()
    await expect(toast(page, "Угоду перенесено в кошик")).toBeVisible()
    await expect(heading(page)).toHaveText("Угоди")
    await page.getByRole("main").getByRole("link", { name: "Кошик" }).click()
    await expect(heading(page)).toHaveText("Кошик: Угоди")
    await expect(
      page.getByRole("list", { name: "Видалені записи" }).first(),
    ).toContainText(CAFE)
  })
})

test.describe("B2: телефон і теми", () => {
  for (const theme of ["light", "dark"] as const) {
    test(`телефон ${theme}: воронка з перемикачем колонки, без прокрутки вбік, axe`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 })
      await openWith(page, { theme }, DEALS)
      await expect(
        page.getByRole("combobox", { name: "Колонка", exact: true }),
      ).toBeVisible()
      await expect(cardsIn(page, "new").first()).toBeVisible()
      await expectNoHorizontalScroll(page)
      await expectNoA11yViolations(page)
    })

    test(`1440 ${theme}: картка угоди й список лідів, axe`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await openWith(page, { theme }, CAFE_PAGE)
      await expect(
        page.getByRole("button", { name: "Змінити", exact: true }),
      ).toHaveAttribute("aria-disabled", "false")
      await expectNoA11yViolations(page)
      await page.goto(LEADS)
      await expect(heading(page)).toHaveText("Ліди")
      await expect(
        page
          .getByRole("grid", { name: "Ліди" })
          .getByRole("row")
          .filter({ has: page.getByRole("gridcell") }),
      ).not.toHaveCount(0)
      await expectNoA11yViolations(page)
    })
  }
})
