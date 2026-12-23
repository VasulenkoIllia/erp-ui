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
 * Крок I1b (ADR-0115): календар задач, наступна задача повтору від сервера, віхи на картці проекту.
 * Засів — `src/mocks/tasks.ts`: особиста задача Олени — `tsk-031`, Марти — `tsk-030`; щотижнева задача —
 * `tsk-003`, віха «Запуск сайту» — `tsk-006`.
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

/** Середа 02.12.2026 у Києві: строки засіву — від цього дня, щотижнева задача — щосереди. */
const NOW = new Date("2026-12-02T08:00:00Z")
const WEEKLY = `${TASKS}/tsk-003`
const MILESTONE_ID = "tsk-006"
const calendarDay = (page: Page, date: string) =>
  page.locator(`[data-slot="calendar"] [data-date="${date}"]`)
const calendarEvent = (page: Page, id: string) =>
  page.locator(`[data-calendar-event="${id}"]`)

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

test.describe("I1: календар, повтор і віхи", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(NOW)
  })

  test("календар: задача на дні строку, віха словом, «Перенести…» змінює строк", async ({
    page,
  }) => {
    await openWith(page, {}, `${TASKS}?layout=calendar`)
    const milestone = calendarDay(page, "2026-12-09").locator(
      `[data-calendar-event="${MILESTONE_ID}"]`,
    )
    await expect(milestone).toContainText("Віха: Запуск сайту")
    await expectNoA11yViolations(page)
    await milestone.focus()
    await page.keyboard.press("Enter")
    // У задачі є картка: меню починається з «Відкрити», «Перенести…» — наступний пункт.
    const menu = page.getByRole("menu")
    await expect(
      menu.getByRole("menuitem", { name: "Відкрити", exact: true }),
    ).toBeFocused()
    await page.keyboard.press("ArrowDown")
    const move = menu.getByRole("menuitem", { name: "Перенести…" })
    await expect(move).toBeFocused()
    await move.press("Enter")
    const dialog = page.getByRole("dialog", { name: "Перенести подію" })
    const input = dialog.getByRole("textbox", { name: "Дата" })
    await expect(input).toBeFocused()
    await input.fill("")
    await input.pressSequentially("11122026")
    await input.press("Enter")
    await expect(dialog).toBeHidden()
    await expect(
      calendarDay(page, "2026-12-11").locator(
        `[data-calendar-event="${MILESTONE_ID}"]`,
      ),
    ).toBeVisible()
    await expect(calendarEvent(page, MILESTONE_ID)).toBeFocused()
    await expect(announcer(page)).toContainText(
      "«Віха: Запуск сайту» перенесено на",
    )
  })

  test("календар: клік по порожньому дню й «Створити задачу» — форма зі строком, нова задача на своєму дні", async ({
    page,
  }) => {
    await openWith(page, {}, `${TASKS}?layout=calendar`)
    await expect(calendarEvent(page, MILESTONE_ID)).toBeVisible()
    const create = page.getByRole("button", { name: /^Створити задачу, / })
    await calendarDay(page, "2026-12-22").click({ position: { x: 12, y: 60 } })
    const form = page.getByRole("dialog", { name: "Нова задача" })
    await expect(form.getByRole("textbox", { name: "Строк" })).toHaveValue(
      "22.12.2026",
    )
    await form
      .getByRole("textbox", { name: "Назва", exact: true })
      .fill("Підготувати договір")
    await form.getByRole("button", { name: "Створити", exact: true }).click()
    await expect(form).toBeHidden()
    await expect(
      calendarDay(page, "2026-12-22").getByRole("button", {
        name: /Підготувати договір/,
      }),
    ).toBeVisible()
    await expect(create).toBeFocused()

    // З клавіатури — кнопка: сьогодні, бо воно на екрані.
    await create.press("Enter")
    await expect(form.getByRole("textbox", { name: "Строк" })).toHaveValue(
      "02.12.2026",
    )
    await page.keyboard.press("Escape")
    await expect(form).toBeHidden()
    await expect(create).toBeFocused()
  })

  test("календар без права створювати: кнопка з причиною, клік по дню нічого не робить", async ({
    page,
  }) => {
    await openWith(page, {}, `${TASKS}?layout=calendar`, { user: USERS.lead })
    await expect(calendarEvent(page, MILESTONE_ID)).toBeVisible()
    await expect(
      page.locator('[data-slot="calendar"]').getByRole("button", {
        name: "Створити задачу",
      }),
    ).toHaveAccessibleDescription("Немає права створювати задачі")
    await calendarDay(page, "2026-12-22").click({ position: { x: 12, y: 60 } })
    await expect(page.getByRole("dialog")).toHaveCount(0)
  })

  test("повтор: «Готово» — наступна задача на дату розкладу, посилання з картки", async ({
    page,
  }) => {
    await openWith(page, {}, WEEKLY)
    const main = page.getByRole("main")
    await expect(heading(page)).toHaveText("Щотижневий звіт замовнику")
    await expect(main.getByText("Щотижня в середу")).toBeVisible()
    await page.getByRole("button", { name: "Змінити", exact: true }).click()
    const form = page.getByRole("dialog", { name: "Змінити задачу" })
    await form.getByRole("combobox", { name: "Етап", exact: true }).click()
    await page.getByRole("option", { name: "Готово", exact: true }).click()
    await form.getByRole("button", { name: "Зберегти", exact: true }).click()
    await expect(form).toBeHidden()
    await expect(toast(page, "Наступна задача на 09.12.2026")).toBeVisible()
    await main.getByRole("link", { name: "Щотижневий звіт замовнику" }).click()
    await expect(page).not.toHaveURL(/tsk-003/)
    await expect(main.getByText("09.12.2026")).toBeVisible()
    await expect(main.getByText("Щотижня в середу")).toBeVisible()
    await expect(main.getByText("Наступна задача")).toHaveCount(0)
  })

  test("форма: повтор без строку — помилка біля строку", async ({ page }) => {
    await openWith(page, {}, TASKS)
    await page.getByRole("button", { name: "Створити задачу" }).click()
    const form = page.getByRole("dialog", { name: "Нова задача" })
    await form.getByRole("textbox", { name: "Назва", exact: true }).fill("Звіт")
    await form
      .getByRole("combobox", { name: "Повторювати", exact: true })
      .click()
    await page.getByRole("option", { name: "Щотижня", exact: true }).click()
    await form.getByRole("button", { name: "Створити", exact: true }).click()
    // Помилка біля строку; той самий текст і в зведенні помилок («Строк: …»).
    await expect(
      form.getByText("Для повтору вкажіть строк", { exact: true }),
    ).toBeVisible()
    await expect(form).toBeVisible()
  })

  test("телефон: календар задач — список тижня, довга назва без прокрутки вбік", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await openWith(page, {}, `${TASKS}?layout=calendar`)
    await expect(
      page
        .getByRole("group", { name: "Вигляд календаря" })
        .getByRole("button", {
          name: "Список",
        }),
    ).toHaveAttribute("aria-pressed", "true")
    // Список поточного тижня: щотижнева задача — на сьогодні.
    await expect(calendarEvent(page, "tsk-003")).toBeVisible()
    await expectNoHorizontalScroll(page)
  })

  test("картка проекту: віхи проекту окремою секцією", async ({ page }) => {
    await openWith(page, {}, `${PROJECTS}/prj-001`)
    const milestones = page.getByRole("grid", { name: /^Віхи проекту / })
    await expect(milestones).toContainText("Запуск сайту")
    await expect(
      milestones.getByRole("row").filter({ has: page.getByRole("gridcell") }),
    ).toHaveCount(1)
  })
})
