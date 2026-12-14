import { expect, test, type Page } from "@playwright/test"

import {
  expectNoA11yViolations,
  expectNoHorizontalScroll,
  openWith,
} from "./helpers"

/**
 * Крок B2b (ADR-0117): конвертація ліда, пропозиція з угоди, причина програшу на дошці й прогноз — на моках демо.
 * Засів — `src/mocks/deals.ts`: «Андрій Мельник» — `lead-001` (компанія «ТОВ «Світанок»», не конвертований),
 * «Сайт для мережі кав'ярень» — `deal-001` (стадія «Нова», клієнт `org-001`). Причина програшу виду `reject` у
 * довіднику A6 демо — одна: «Немає бюджету».
 */
const DEALS = "/#/m/B2/deals"
const LEADS = "/#/m/B2/leads"
const CAFE = "Сайт для мережі кав'ярень"
const CAFE_PAGE = `${DEALS}/deal-001`
const LEAD_PAGE = `${LEADS}/lead-001`

const heading = (page: Page) => page.getByRole("heading", { level: 1 })
const toast = (page: Page, text: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text }).last()
const cardsIn = (page: Page, column: string) =>
  page.locator(`[data-kanban-cards="${column}"] [data-kanban-card]`)
const cafeMenu = (page: Page) =>
  page.getByRole("button", { name: `Дії: ${CAFE}`, exact: true })

test.describe("B2b: конвертація ліда", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("лід — у контакт, компанію й угоду; замість кнопки — «Конвертовано» з посиланням на угоду", async ({
    page,
  }) => {
    await openWith(page, {}, LEAD_PAGE)
    await expect(heading(page)).toHaveText("Андрій Мельник")
    await page
      .getByRole("button", { name: "Конвертувати", exact: true })
      .click()
    const dialog = page.getByRole("dialog", { name: "Конвертувати лід" })
    await expect(
      dialog.getByRole("textbox", { name: "Назва угоди" }),
    ).toHaveValue("ТОВ «Світанок»")
    await expectNoA11yViolations(page)
    await dialog
      .getByRole("button", { name: "Конвертувати", exact: true })
      .click()
    await expect(toast(page, "Лід конвертовано: Андрій Мельник")).toBeVisible()
    await expect(dialog).toBeHidden()

    const converted = page.getByRole("region", { name: "Конвертовано" })
    await expect(converted).toContainText("Андрій Мельник")
    await expect(
      page.getByRole("button", { name: "Конвертувати", exact: true }),
    ).toHaveCount(0)
    await expect(page.getByRole("main")).toContainText("Кваліфікований")
    await converted.locator('a[href*="/m/B2/deals/"]').click()
    await expect(heading(page)).toHaveText("ТОВ «Світанок»")
  })
})

test.describe("B2b: причина програшу й пропозиція", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("у «Програно» — лише з причиною; «Залишити як є» лишає картку на місці", async ({
    page,
  }) => {
    await openWith(page, {}, `${DEALS}?tab=all`)
    await expect(cardsIn(page, "new").first()).toBeVisible()
    await cafeMenu(page).click()
    await page.getByRole("menuitemradio", { name: "Програно" }).click()
    // Питання причини — `ConfirmDialog`, роль `alertdialog`.
    const dialog = page.getByRole("alertdialog", { name: "Чому програли?" })
    await dialog.getByRole("button", { name: "Залишити як є" }).click()
    await expect(dialog).toBeHidden()
    await expect(cardsIn(page, "new").filter({ hasText: CAFE })).toHaveCount(1)

    await cafeMenu(page).click()
    await page.getByRole("menuitemradio", { name: "Програно" }).click()
    await dialog.getByRole("button", { name: "Перенести в «Програно»" }).click()
    await expect(dialog).toContainText("Виберіть причину програшу")
    await dialog.getByRole("combobox", { name: "Причина" }).click()
    await page.getByRole("option", { name: "Немає бюджету" }).click()
    await expectNoA11yViolations(page)
    await dialog.getByRole("button", { name: "Перенести в «Програно»" }).click()
    await expect(dialog).toBeHidden()
    await expect(page.locator("#erp-ui-announcer")).toContainText(
      `«${CAFE}» тепер у колонці «Програно»`,
    )
    await expect(cardsIn(page, "new").filter({ hasText: CAFE })).toHaveCount(0)

    await page.goto(CAFE_PAGE)
    await expect(heading(page)).toHaveText(CAFE)
    await expect(page.getByRole("main")).toContainText("Немає бюджету")
  })

  test("«Створити пропозицію» — чернетка пропозиції B3; на угоді — «Відкрити пропозицію»", async ({
    page,
  }) => {
    await openWith(page, {}, CAFE_PAGE)
    await page.getByRole("button", { name: "Створити пропозицію" }).click()
    await expect(
      toast(page, "Пропозицію створено. Додайте рядки й надішліть клієнту."),
    ).toBeVisible()
    await expect(page).toHaveURL(/#\/m\/B3\/quotes\/[^/]+$/)
    await expect(heading(page)).toHaveText("Пропозиція без номера")

    await page.goto(CAFE_PAGE)
    await expect(heading(page)).toHaveText(CAFE)
    await expect(
      page.getByRole("link", { name: "Відкрити пропозицію" }),
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Створити пропозицію" }),
    ).toHaveCount(0)
  })
})

test.describe("B2b: прогноз", () => {
  for (const theme of ["light", "dark"] as const) {
    test(`1440 ${theme}: рядки місяців і «Разом», axe`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await openWith(page, { theme }, `${DEALS}?layout=forecast`)
      const table = page.getByRole("table", { name: "Прогноз за місяцями" })
      await expect(table.getByRole("row", { name: /^Разом/ })).toBeVisible()
      await expect(
        table.getByRole("row", { name: /^Прострочені/ }),
      ).toBeVisible()
      await expectNoA11yViolations(page)
    })

    test(`телефон ${theme}: прогноз без прокрутки сторінки вбік, axe`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 })
      await openWith(page, { theme }, `${DEALS}?layout=forecast`)
      await expect(
        page
          .getByRole("table", { name: "Прогноз за місяцями" })
          .getByRole("row", { name: /^Разом/ }),
      ).toBeVisible()
      await expectNoHorizontalScroll(page)
      await expectNoA11yViolations(page)
    })
  }
})
