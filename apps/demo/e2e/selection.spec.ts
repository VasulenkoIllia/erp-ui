import { expect, test, type Page } from "@playwright/test"

import {
  expectNoA11yViolations,
  expectNoHorizontalScroll,
  openWith,
} from "./helpers"

/** Перемикач, контекстне меню, колір із даних і вибір кольору (ADR-0118). */
const PAGE = "/#/selection"
const HEIGHT = 900

const group = (page: Page, name: string) =>
  page.getByRole("radiogroup", { name, exact: true })

test.describe("сторінка перемикачів і кольору", () => {
  for (const width of [360, 768, 1440] as const)
    for (const theme of ["light", "dark"] as const)
      test(`${width}px ${theme}: без прокрутки вбік і порушень axe`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: HEIGHT })
        await openWith(page, { palette: "sapphire", theme }, PAGE)
        await expect(
          page.getByRole("radio", { name: "Синій", exact: true }),
        ).toHaveCount(4)
        await expectNoHorizontalScroll(page)
        await expectNoA11yViolations(page)
      })
})

test.describe("сегментований перемикач", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: HEIGHT })
    await openWith(page, { palette: "sapphire", theme: "light" }, PAGE)
  })

  test("стрілки змінюють вибір, вимкнений варіант пропускають; одна зупинка Tab", async ({
    page,
  }) => {
    const view = group(page, "Подання")
    await view.getByRole("radio", { name: "Таблиця" }).focus()
    await page.keyboard.press("ArrowRight")
    await expect(view.getByRole("radio", { name: "Дошка" })).toBeFocused()
    await expect(page.getByText("У даних: board")).toBeVisible()
    // Календар вимкнений: стрілка далі повертає на «Таблицю».
    await page.keyboard.press("ArrowRight")
    await expect(view.getByRole("radio", { name: "Таблиця" })).toBeFocused()
    // Той самий стан у перемикачі лише з іконками: назва сегмента — для скрінрідера.
    await expect(
      group(page, "Подання (лише іконки)").getByRole("radio", {
        name: "Таблиця",
      }),
    ).toHaveAttribute("aria-checked", "true")
    await page.keyboard.press("Tab")
    await expect(
      group(page, "Подання (лише іконки)").getByRole("radio", {
        name: "Таблиця",
      }),
    ).toBeFocused()
  })

  test("лише читання не змінює; обов'язковий без вибору показує помилку до вибору", async ({
    page,
  }) => {
    const readOnly = group(page, "Лише читання: немає права змінити")
    await expect(readOnly).toHaveAttribute("aria-readonly", "true")
    await readOnly.getByRole("radio", { name: "Відкрито" }).click()
    await expect(
      readOnly.getByRole("radio", { name: "Закрито" }),
    ).toHaveAttribute("aria-checked", "true")
    const required = group(page, "Хто бачить запис")
    await expect(required).toHaveAttribute("aria-invalid", "true")
    await expect(page.getByText("Оберіть, хто бачить запис.")).toBeVisible()
    await required.getByRole("radio", { name: "Мої" }).click()
    await expect(required).not.toHaveAttribute("aria-invalid")
    await expect(page.getByText("У даних: mine")).toBeVisible()
  })
})

test.describe("контекстне меню", () => {
  test("правий клік відкриває ті самі дії, що й «⋯»; вимкнена дія не спрацьовує", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: HEIGHT })
    await openWith(page, { palette: "sapphire", theme: "light" }, PAGE)
    const rows = page.getByRole("list", { name: "Рахунки", exact: true })
    await rows.getByText("РАХ-2026-0013").click({ button: "right" })
    const menu = page.getByRole("menu")
    await expect(menu.getByRole("menuitem")).toHaveText([
      "Відкрити",
      "Дублювати",
      "В архів",
      "Видалити",
    ])
    await expect(
      menu.getByRole("menuitem", { name: "В архів" }),
    ).toHaveAttribute("aria-disabled", "true")
    await menu.getByRole("menuitem", { name: "Дублювати" }).click()
    await expect(menu).toBeHidden()
    await expect(
      page.getByRole("status").filter({ hasText: "Остання дія" }),
    ).toHaveText("Остання дія: Дублювати, РАХ-2026-0013")
    // Видима кнопка з тими самими діями — для клавіатури й скрінрідера.
    await page.getByRole("button", { name: "Дії: РАХ-2026-0014" }).click()
    await expect(page.getByRole("menu").getByRole("menuitem")).toHaveText([
      "Відкрити",
      "Дублювати",
      "В архів",
      "Видалити",
    ])
    // Правий клік у відкритому «⋯» спливає в React крізь портал до рядка, але меню рядка не відкриває.
    await page
      .getByRole("menu")
      .getByRole("menuitem", { name: "Відкрити" })
      .click({ button: "right" })
    await expect(
      page.locator('[data-slot="context-menu-content"]'),
    ).toHaveCount(0)
    await page.keyboard.press("Escape")
  })
})

test.describe("вибір кольору", () => {
  test("клік і стрілки вибирають колір, назва вибраного видно; без кольору — помилка", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openWith(page, { palette: "sapphire", theme: "dark" }, PAGE)
    const service = group(page, "Колір послуги")
    await service.getByRole("radio", { name: "Червоний" }).click()
    await expect(page.getByText("У даних: red")).toBeVisible()
    await page.keyboard.press("ArrowLeft")
    await expect(service.getByRole("radio", { name: "Рожевий" })).toBeFocused()
    await expect(page.getByText("У даних: pink")).toBeVisible()
    const priority = group(page, "Колір пріоритету")
    await expect(priority).toHaveAttribute("aria-invalid", "true")
    await priority.getByRole("radio", { name: "Зелений" }).click()
    await expect(priority).not.toHaveAttribute("aria-invalid")
    await expect(page.getByText("Оберіть колір.")).toBeHidden()
  })
})
