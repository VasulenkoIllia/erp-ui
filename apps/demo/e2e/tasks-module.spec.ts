import { expect, test, type Page } from "@playwright/test"

import {
  USERS,
  expectNoA11yViolations,
  expectNoHorizontalScroll,
  openWith,
} from "./helpers"

/**
 * Крок I1a (ADR-0114): модуль I1 «Проекти й задачі» на моках демо. Дошка задач з перенесенням і швидким
 * створенням, особиста задача (без проекту) — лише відповідальному, і керівникові з правом на всі задачі
 * її не видно; картка проекту з його задачами; видалення в кошик; телефон, темна тема, axe.
 * Засів — `src/mocks/tasks.ts`: особиста задача Олени — `tsk-031`, Марти — `tsk-030`.
 */
const TASKS = "/#/m/I1/tasks"
const PROJECTS = "/#/m/I1/projects"
const OLENA_PERSONAL = `${TASKS}/tsk-031`
const OLENA_PERSONAL_TITLE = "Записати ідеї для презентації"
const MARTA_PERSONAL = `${TASKS}/tsk-030`
const PERSONAL_HINT = "Без проекту: задачу бачить лише відповідальний"

const cardsIn = (page: Page, column: string) =>
  page.locator(`[data-kanban-cards="${column}"] [data-kanban-card]`)
const menusIn = (page: Page, column: string) =>
  page.locator(`[data-kanban-cards="${column}"] [data-kanban-card-menu]`)
const announcer = (page: Page) => page.locator("#erp-ui-announcer")
const toast = (page: Page, text: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text }).last()
const heading = (page: Page) => page.getByRole("heading", { level: 1 })

test.describe("I1: дошка задач", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openWith(page, {}, TASKS)
    await expect(cardsIn(page, "todo").first()).toBeVisible()
  })

  test("вкладка «Відкриті» — лише колонки відкритих етапів", async ({
    page,
  }) => {
    await expect(page.locator("[data-kanban-column]")).toHaveCount(2)
    await page.getByRole("tab", { name: /^Усі/ }).click()
    await expect(page.locator("[data-kanban-column]")).toHaveCount(4)
    // «Скасовано» — згорнута колонка: кнопка, а не список карток.
    await expect(page.locator("[data-kanban-cards]")).toHaveCount(3)
    await expect(page.locator('[data-kanban-toggle="cancelled"]')).toBeVisible()
  })

  test("«Перемістити в…»: задача в колонці «В роботі», оголошення", async ({
    page,
  }) => {
    const before = await cardsIn(page, "in_progress").count()
    const menu = menusIn(page, "todo").first()
    const title = (await menu.getAttribute("aria-label"))?.replace(/^Дії: /, "")
    await menu.click()
    await page.getByRole("menuitemradio", { name: "В роботі" }).click()
    await expect(cardsIn(page, "in_progress")).toHaveCount(before + 1)
    await expect(announcer(page)).toContainText(
      `«${title ?? ""}» тепер у колонці «В роботі»`,
    )
  })

  test("швидке створення без фільтра проекту — особиста задача автора", async ({
    page,
  }) => {
    await page
      .getByRole("button", { name: "Додати картку в колонку «Нова»" })
      .click()
    const field = page.getByRole("textbox", { name: "Назва задачі" })
    await expect(field).toBeFocused()
    await field.fill("Замовити візитки")
    await field.press("Enter")
    await expect(announcer(page)).toContainText(
      "Створено «Замовити візитки» у колонці «Нова»",
    )
    const card = cardsIn(page, "todo").filter({ hasText: "Замовити візитки" })
    await expect(card).toContainText("Особиста")
  })
})

test.describe("I1: особисті задачі", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("своя особиста — з поясненням у полі «Проект»", async ({ page }) => {
    await openWith(page, {}, OLENA_PERSONAL)
    await expect(heading(page)).toHaveText(OLENA_PERSONAL_TITLE)
    await expect(page.getByText("Особиста", { exact: true })).toBeVisible()
    await expect(page.getByText(PERSONAL_HINT)).toBeVisible()
  })

  test("керівник із правом на всі задачі чужої особистої не бачить", async ({
    page,
  }) => {
    await openWith(page, {}, OLENA_PERSONAL, { user: USERS.lead })
    await expect(page.getByText(/не знайдено/i).first()).toBeVisible()
    await expect(page.getByText(OLENA_PERSONAL_TITLE)).toHaveCount(0)
  })

  test("менеджер бачить свої задачі, особиста колеги — «не знайдено»", async ({
    page,
  }) => {
    await openWith(page, {}, MARTA_PERSONAL, { user: USERS.sales })
    await expect(page.getByText(/не знайдено/i).first()).toBeVisible()
    await page.goto(`${TASKS}?tab=personal&layout=table`)
    const rows = page
      .getByRole("grid", { name: "Задачі" })
      .getByRole("row")
      .filter({ has: page.getByRole("gridcell") })
    await expect(rows).toHaveCount(2)
    await expect(rows.filter({ hasText: "Особиста" })).toHaveCount(2)
  })

  test("форма без проекту створює особисту задачу; картка з поясненням", async ({
    page,
  }) => {
    await openWith(page, {}, TASKS)
    await page.getByRole("button", { name: "Створити задачу" }).click()
    const form = page.getByRole("dialog", { name: "Нова задача" })
    await expect(
      form.getByText(
        "Без проекту задача особиста: її бачитиме лише відповідальний.",
      ),
    ).toBeVisible()
    await form.getByLabel("Назва", { exact: true }).fill("Оновити резюме")
    await form.getByRole("button", { name: "Створити" }).click()
    await expect(toast(page, "Задачу створено: Оновити резюме")).toBeVisible()
    await expect(heading(page)).toHaveText("Оновити резюме")
    await expect(page.getByText(PERSONAL_HINT)).toBeVisible()
  })
})

test.describe("I1: проекти й кошик", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("картка проекту: його задачі й перехід до них у списку", async ({
    page,
  }) => {
    await openWith(page, {}, `${PROJECTS}/prj-001`)
    // Назва проекту — із запису: заголовок до завантаження показує загальне «Проект».
    const table = page.getByRole("grid", { name: /^Задачі проекту / })
    await expect(
      table.getByRole("row").filter({ has: page.getByRole("gridcell") }),
    ).not.toHaveCount(0)
    await page.getByRole("link", { name: "Усі задачі проекту" }).click()
    await expect(page).toHaveURL(/projectId=prj-001/)
    await expect(heading(page)).toHaveText("Задачі")
    await expectNoA11yViolations(page)
  })

  test("видалена задача — у кошику задач", async ({ page }) => {
    await openWith(page, {}, OLENA_PERSONAL)
    await page.getByRole("button", { name: "Видалити", exact: true }).click()
    await expect(toast(page, "Задачу перенесено в кошик")).toBeVisible()
    await expect(heading(page)).toHaveText("Задачі")
    await page.getByRole("main").getByRole("link", { name: "Кошик" }).click()
    await expect(heading(page)).toHaveText("Кошик: Задачі")
    await expect(
      page.getByRole("list", { name: "Видалені записи" }).first(),
    ).toContainText(OLENA_PERSONAL_TITLE)
  })
})

test.describe("I1: телефон і теми", () => {
  for (const theme of ["light", "dark"] as const) {
    test(`телефон ${theme}: дошка з перемикачем колонки, без прокрутки вбік, axe`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 })
      await openWith(page, { theme }, TASKS)
      await expect(
        page.getByRole("combobox", { name: "Колонка", exact: true }),
      ).toBeVisible()
      await expect(cardsIn(page, "todo").first()).toBeVisible()
      await expectNoHorizontalScroll(page)
      await expectNoA11yViolations(page)
    })

    test(`1440 ${theme}: картка задачі й список проектів, axe`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await openWith(page, { theme }, `${TASKS}/tsk-001`)
      await expect(
        page.getByRole("button", { name: "Змінити", exact: true }),
      ).toBeVisible()
      await expectNoA11yViolations(page)
      await page.goto(PROJECTS)
      await expect(heading(page)).toHaveText("Проекти")
      await expect(
        page
          .getByRole("grid", { name: "Проекти" })
          .getByRole("row")
          .filter({ has: page.getByRole("gridcell") }),
      ).not.toHaveCount(0)
      await expectNoA11yViolations(page)
    })
  }
})
