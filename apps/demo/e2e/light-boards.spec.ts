import { expect, test, type Page } from "@playwright/test"

import {
  expectNoA11yViolations,
  expectNoHorizontalScroll,
  openWith,
} from "./helpers"

/**
 * Легкий набір, дошка й календар (ADR-0122): людина додає, перейменовує, переставляє й видаляє колонку мишею й з
 * клавіатури; подію створює кліком по порожньому дню чи годині й кнопкою. Сервер — у сторінці
 * (apps/demo/src/pages/light-boards-model.ts), без входу кіта.
 */
const PAGE = "/#/light-boards"

/** Середа 02.12.2026, 10:00 у Києві. */
const NOW = new Date("2026-12-02T08:00:00Z")

const board = (page: Page) => page.getByRole("region", { name: "Задачі" })
const names = (page: Page) =>
  board(page)
    .getByRole("heading", { level: 2 })
    .evaluateAll((all) => all.map((each) => each.firstChild?.textContent ?? ""))
const menuOf = (page: Page, column: string) =>
  board(page).getByRole("button", { name: `Дії з колонкою «${column}»` })
const announcer = (page: Page) => page.locator("#erp-ui-announcer")
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text })

async function open(page: Page, seed = {}) {
  await page.clock.setFixedTime(NOW)
  await openWith(page, seed, PAGE, { user: null })
  await expect(menuOf(page, "Нові")).toBeVisible()
}

/** Пункт меню колонки з клавіатури: Enter на «⋯», стрілки до пункту, Enter. */
async function chooseByKeyboard(page: Page, column: string, item: string) {
  await menuOf(page, column).focus()
  await page.keyboard.press("Enter")
  const target = page.getByRole("menuitem", { name: item })
  await expect(page.getByRole("menuitem").first()).toBeFocused()
  await target.press("Enter")
  await expect(page.getByRole("menu")).toBeHidden()
}

test.describe("легкий набір: колонки дошки", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await open(page)
  })

  test("з клавіатури: перейменувати, переставити, фокус лишається на меню колонки", async ({
    page,
  }) => {
    await chooseByKeyboard(page, "Нові", "Перейменувати")
    const field = board(page).getByRole("textbox", {
      name: "Нова назва колонки «Нові»",
    })
    await expect(field).toBeFocused()
    await expect(field).toHaveValue("Нові")
    await field.fill("")
    await field.press("Enter")
    await expect(board(page).getByRole("alert")).toBeVisible()
    await field.fill("Черга")
    await field.press("Enter")
    await expect(menuOf(page, "Черга")).toBeFocused()
    await expect(announcer(page)).toContainText(
      "Колонка тепер називається «Черга»",
    )

    await chooseByKeyboard(page, "Черга", "Перемістити праворуч")
    // Нове місце — одразу, до відповіді сервера.
    expect(await names(page)).toEqual([
      "У роботі",
      "Черга",
      "На перевірці",
      "Готово",
    ])
    await expect(menuOf(page, "Черга")).toBeFocused()
    await expect(announcer(page)).toContainText(
      "Колонка «Черга» тепер на місці 2 з 4",
    )
    // Скасоване перейменування повертає фокус туди ж.
    await chooseByKeyboard(page, "Черга", "Перейменувати")
    await page.keyboard.press("Escape")
    await expect(menuOf(page, "Черга")).toBeFocused()
  })

  test("перетягування за назву: нове місце, картка й колонка одна одній не заважають", async ({
    page,
  }) => {
    const title = (name: string) =>
      board(page).getByRole("heading", { level: 2, name: new RegExp(name) })
    await title("Готово").dragTo(title("Нові"), {
      targetPosition: { x: 4, y: 8 },
    })
    await expect
      .poll(() => names(page))
      .toEqual(["Готово", "Нові", "У роботі", "На перевірці"])
    await expect(announcer(page)).toContainText(
      "Колонка «Готово» тепер на місці 1 з 4",
    )
    // Кидають і нижче, на картки: місце визначає найближча шапка.
    await title("Готово").dragTo(
      board(page).locator('[data-kanban-cell="doing"]'),
      { targetPosition: { x: 200, y: 20 } },
    )
    await expect
      .poll(() => names(page))
      .toEqual(["Нові", "У роботі", "Готово", "На перевірці"])

    const card = board(page)
      .locator('[data-kanban-cards="new"] > [data-kanban-card]')
      .first()
    await card.dragTo(board(page).locator('[data-kanban-cell="done"]'))
    await expect(
      board(page).locator('[data-kanban-cards="done"] > [data-kanban-card]'),
    ).toHaveCount(2)
    expect(await names(page)).toEqual([
      "Нові",
      "У роботі",
      "Готово",
      "На перевірці",
    ])
  })

  test("додати й видалити: картки переходять у вибрану колонку, фокус — на неї", async ({
    page,
  }) => {
    await board(page).getByRole("button", { name: "Додати колонку" }).click()
    const field = board(page).getByRole("textbox", {
      name: "Назва нової колонки",
    })
    await expect(field).toBeFocused()
    await field.fill("Архів")
    await field.press("Enter")
    await expect(menuOf(page, "Архів")).toBeVisible()
    await expect(field).toHaveValue("")
    // П'ята колонка ширша за екран: дошка прокручується за полем, у якому людина пише далі.
    await expect(field).toBeInViewport({ ratio: 1 })
    await field.press("Escape")
    await expect(
      board(page).getByRole("button", { name: "Додати колонку" }),
    ).toBeFocused()

    await chooseByKeyboard(page, "У роботі", "Видалити колонку")
    const dialog = page.getByRole("alertdialog", {
      name: "Видалити колонку «У роботі»?",
    })
    await expect(dialog).toContainText("Зараз на дошці їх 2.")
    const target = dialog.getByRole("combobox", {
      name: "Куди перенести картки",
    })
    await expect(target).toContainText("Нові")
    await dialog.getByRole("button", { name: "Скасувати" }).click()
    await expect(menuOf(page, "У роботі")).toBeFocused()

    await chooseByKeyboard(page, "У роботі", "Видалити колонку")
    await target.click()
    await page.getByRole("option", { name: "Архів" }).click()
    await expectNoA11yViolations(page)
    await dialog.getByRole("button", { name: "Видалити колонку" }).click()
    await expect(dialog).toBeHidden()
    await expect(menuOf(page, "У роботі")).toHaveCount(0)
    await expect(menuOf(page, "Архів")).toBeFocused()
    await expect(
      board(page)
        .getByRole("list", { name: /^Архів/ })
        .getByRole("listitem"),
    ).toHaveCount(2)
  })

  test("збій: колонка повертається на місце, вікно видалення лишається з причиною", async ({
    page,
  }) => {
    await page.getByRole("radio", { name: "Немає з'єднання" }).click()
    await chooseByKeyboard(page, "Нові", "Перемістити праворуч")
    await expect(
      toast(page, "Не вдалося перемістити колонку «Нові»"),
    ).toBeVisible()
    expect((await names(page))[0]).toBe("Нові")

    await page.getByRole("radio", { name: "Свій текст" }).click()
    await chooseByKeyboard(page, "Нові", "Видалити колонку")
    const dialog = page.getByRole("alertdialog")
    await dialog.getByRole("button", { name: "Видалити колонку" }).click()
    await expect(dialog.getByRole("alert")).toHaveText(
      "Колонки можна змінювати лише в робочий час",
    )
    await dialog.getByRole("button", { name: "Скасувати" }).click()
    await expect(menuOf(page, "Нові")).toBeFocused()
  })

  test("без права — причина в меню й на «Додати колонку»; порожня дошка", async ({
    page,
  }) => {
    const denied = page.getByRole("region", {
      name: "Без права змінювати колонки",
    })
    await denied.getByRole("button", { name: "Дії з колонкою «Нові»" }).click()
    await expect(page.getByRole("menuitem")).toHaveText([
      "Колонки змінює керівник відділу",
    ])
    await page.keyboard.press("Escape")
    await expect(
      denied.getByRole("button", { name: "Додати колонку" }),
    ).toHaveAccessibleDescription("Колонки змінює керівник відділу")

    const empty = page.getByRole("region", { name: "Ще без колонок" })
    await expect(empty).toContainText("Колонок ще немає")
    await empty.getByRole("button", { name: "Додати колонку" }).click()
    const field = empty.getByRole("textbox", { name: "Назва нової колонки" })
    for (const name of ["Перша", "Друга"]) {
      await expect(field).toBeFocused()
      await expect(field).toHaveValue("")
      await field.pressSequentially(name)
      await field.press("Enter")
      await expect(
        empty.getByRole("heading", { level: 2, name: new RegExp(`^${name}`) }),
      ).toBeVisible()
    }
    await expect(field).toBeFocused()
  })
})

const calendar = (page: Page) => page.getByRole("region", { name: "Зустрічі" })
const form = (page: Page) => page.getByRole("dialog", { name: "Нова зустріч" })
const createButton = (page: Page) =>
  calendar(page).getByRole("button", { name: /^Нова зустріч/ })

async function expectForm(page: Page, date: string, time: string) {
  await expect(form(page)).toBeVisible()
  await expect(form(page).getByRole("textbox", { name: "Дата" })).toHaveValue(
    date,
  )
  await expect(form(page).getByLabel("Час")).toHaveValue(time)
}

test.describe("легкий набір: створення в календарі", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await open(page)
    await expect(createButton(page)).toBeVisible()
  })

  test("клік по порожньому дню й годині; клік по події й повз відкрите меню чи «ще N» форму не відкриває", async ({
    page,
  }) => {
    await calendar(page)
      .locator('[data-date="2026-12-16"]')
      .click({ position: { x: 20, y: 60 } })
    await expectForm(page, "16.12.2026", "")
    await form(page).getByRole("textbox", { name: "Назва" }).fill("Огляд")
    await form(page).getByRole("button", { name: "Створити" }).click()
    await expect(form(page)).toBeHidden()
    await expect(createButton(page)).toBeFocused()
    const created = calendar(page).getByRole("button", { name: /Огляд/ })
    await expect(created).toBeVisible()

    // Меню події відкриває своє, а клік повз нього по порожньому дню лише закриває його.
    const emptyDay = await calendar(page)
      .locator('[data-date="2026-12-22"]')
      .boundingBox()
    if (!emptyDay) throw new Error("немає дня")
    const clickEmptyDay = () =>
      page.mouse.click(emptyDay.x + 20, emptyDay.y + 60)
    await created.click()
    await expect(page.getByRole("menu")).toBeVisible()
    await clickEmptyDay()
    await expect(page.getByRole("menu")).toBeHidden()
    await expect(form(page)).toHaveCount(0)
    const more = calendar(page)
      .locator('[data-date="2026-12-10"]')
      .getByText(/ще \d/)
    await more.click()
    const list = page.locator('[role="dialog"][data-date="2026-12-10"]')
    await expect(list).toBeVisible()
    await clickEmptyDay()
    await expect(list).toHaveCount(0)
    await expect(form(page)).toHaveCount(0)
    // Список закрито — той самий клік знову створює.
    await clickEmptyDay()
    await expectForm(page, "22.12.2026", "")
    await page.keyboard.press("Escape")
    await expect(form(page)).toBeHidden()

    await calendar(page).getByRole("button", { name: "Тиждень" }).click()
    const lane = calendar(page).locator('[data-date="2026-12-04"]').last()
    const slot = calendar(page).locator('[data-time="11:30:00"]').first()
    await slot.scrollIntoViewIfNeeded()
    const x = await lane.boundingBox()
    const y = await slot.boundingBox()
    if (!x || !y) throw new Error("немає сітки годин")
    await page.mouse.click(x.x + x.width / 2, y.y + y.height / 2)
    await expectForm(page, "04.12.2026", "11:30")
    await page.keyboard.press("Escape")
    await expect(form(page)).toBeHidden()
    await expect(createButton(page)).toBeFocused()
  })

  test("кнопка з клавіатури: сьогодні, в іншому місяці — перше число, у дні — той день", async ({
    page,
  }) => {
    await createButton(page).press("Enter")
    await expectForm(page, "02.12.2026", "")
    await page.keyboard.press("Escape")
    await expect(createButton(page)).toBeFocused()

    await calendar(page)
      .getByRole("button", { name: "Наступний місяць" })
      .click()
    await expect(createButton(page)).toHaveAccessibleName(
      /^Нова зустріч, 1 січня 2027/,
    )
    await createButton(page).press("Enter")
    await expectForm(page, "01.01.2027", "")
    await page.keyboard.press("Escape")

    await calendar(page)
      .getByRole("link", { name: /15 січня/ })
      .press("Enter")
    await createButton(page).press("Enter")
    await expectForm(page, "15.01.2027", "")
  })

  test("без права: кнопка з причиною, клік по дню нічого не робить", async ({
    page,
  }) => {
    await page.getByRole("radio", { name: "Немає права" }).click()
    await expect(createButton(page)).toHaveAttribute("aria-disabled", "true")
    await expect(createButton(page)).toHaveAccessibleDescription(
      "Створювати зустрічі може менеджер",
    )
    await calendar(page)
      .locator('[data-date="2026-12-16"]')
      .click({ position: { x: 20, y: 60 } })
    await expect(page.getByRole("dialog")).toHaveCount(0)
  })
})

for (const { width, theme } of [
  { width: 360, theme: "light" },
  { width: 768, theme: "dark" },
  { width: 1440, theme: "light" },
] as const)
  test(`легкий набір, дошка й календар ${String(width)} ${theme}: без прокрутки вбік і зауважень axe`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await open(page, { theme })
    await expect(createButton(page)).toBeVisible()
    await expectNoHorizontalScroll(page)
    await expectNoA11yViolations(page)
    await chooseByKeyboard(page, "Нові", "Перейменувати")
    await expectNoHorizontalScroll(page)
    await expectNoA11yViolations(page)
  })

test("телефон: одна колонка, нове місце й нову колонку видно сповіщенням, після видалення — колонка з картками", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await menuOf(page, "Нові").click()
  await page.getByRole("menuitem", { name: "Перемістити праворуч" }).click()
  await expect(toast(page, "Колонка «Нові» тепер на місці 2 з 4")).toBeVisible()
  await expect(menuOf(page, "Нові")).toBeVisible()
  await board(page).getByRole("button", { name: "Додати колонку" }).click()
  await page.keyboard.type("Архів")
  await page.keyboard.press("Enter")
  await expect(toast(page, "Додано колонку «Архів»")).toBeVisible()
  await page.keyboard.press("Escape")
  await menuOf(page, "Нові").click()
  await page.getByRole("menuitem", { name: "Видалити колонку" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Видалити колонку" })
    .click()
  await expect(menuOf(page, "У роботі")).toBeVisible()
  await expect(
    board(page).getByRole("combobox", { name: "Колонка" }),
  ).toContainText("У роботі: 5")
})
