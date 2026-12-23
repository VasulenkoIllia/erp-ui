import { expect, test, type Page } from "@playwright/test"

import {
  expectNoA11yViolations,
  expectNoHorizontalScroll,
  openWith,
} from "./helpers"

/**
 * Легкий набір, списки й пошук (ADR-0120): вкладки з числами, фільтри в адресі, масові дії, закріплення, вибір запису.
 * Сервер — у сторінці (apps/demo/src/pages/light-lists-model.ts), вхід кіта не потрібен.
 */
const PAGE = "/#/light-lists"

const open = (page: Page, seed = {}, path = PAGE) =>
  openWith(page, seed, path, { user: null })
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })
const tab = (page: Page, name: RegExp) => page.getByRole("tab", { name })
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text })
const selectPage = (page: Page) =>
  page.getByRole("checkbox", { name: "Вибрати рядки на сторінці" }).click()

test.describe("легкий набір: списки й пошук", () => {
  for (const { width, theme } of [
    { width: 360, theme: "light" },
    { width: 768, theme: "dark" },
    { width: 1440, theme: "light" },
  ] as const)
    test(`сторінка, фільтри й вибір ${String(width)} ${theme}: без прокрутки вбік і зауважень axe`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await open(page, { theme })
      // Назва зі «сервера»: стани поля вже на місці.
      await expect(page.getByText("Запис не знайдено")).toBeVisible()
      await expectNoHorizontalScroll(page)
      await expectNoA11yViolations(page)

      await button(page, "Фільтри").click()
      const panel = page.getByRole("dialog", { name: "Фільтри" })
      await expect(panel.getByLabel("Клієнт", { exact: true })).toBeVisible()
      await expectNoA11yViolations(page)
      await page.keyboard.press("Escape")
      await expect(panel).toBeHidden()

      await selectPage(page)
      await expect(button(page, "Зняти вибір")).toBeVisible()
      await expectNoHorizontalScroll(page)
      await expectNoA11yViolations(page)
    })

  test("вкладка й фільтр за клієнтом — в адресі: «Назад» і перезавантаження повертають стан", async ({
    page,
  }) => {
    await open(page)
    await tab(page, /^Прострочені/).click()
    await expect(page).toHaveURL(/tab=overdue/)

    await button(page, "Фільтри").click()
    const panel = page.getByRole("dialog", { name: "Фільтри" })
    await panel.getByLabel("Клієнт", { exact: true }).click()
    await page.getByRole("combobox", { name: "Пошук: Клієнт" }).fill("ромашка")
    const option = page.getByRole("option", { name: /^ТОВ «Ромашка» Одеса$/ })
    await expect(page.getByRole("option")).toHaveCount(6)
    await option.click()
    await panel.getByRole("button", { name: "Застосувати" }).click()
    await expect(page).toHaveURL(/client=3/)
    const chips = page.getByRole("list", { name: "Активні фільтри" })
    await expect(chips).toContainText("Клієнт: ТОВ «Ромашка»")

    await page.reload()
    await expect(chips).toContainText("Клієнт: ТОВ «Ромашка»")
    await expect(tab(page, /^Прострочені/)).toHaveAttribute(
      "aria-selected",
      "true",
    )
    await page.goBack()
    await expect(chips).toHaveCount(0)
    await expect(page).toHaveURL(/tab=overdue/)
  })

  test("масова дія: числа й «Подробиці», вікно лишається на збій, причина обов'язкова", async ({
    page,
  }) => {
    await open(page)
    await selectPage(page)
    await button(page, "Позначити оплаченими").click()
    const confirm = page.getByRole("alertdialog", {
      name: "Позначити оплаченими 10 рахунків?",
    })
    await expectNoA11yViolations(page)
    await confirm.getByRole("button", { name: "Позначити 10 рахунків" }).click()
    const result = toast(page, "Готово 5 з 10, не вдалося: 5")
    await expect(result).toBeVisible()
    await expect(confirm).toBeHidden()
    await expect(button(page, "Зняти вибір")).toHaveCount(0)
    await result.getByRole("button", { name: "Подробиці" }).click()
    const details = page.getByRole("dialog", { name: "Не вдалося: 5" })
    await expect(details).toContainText("Рахунок уже оплачено: 2")
    await expect(details).toContainText("Р-0004, Р-0008")
    await expectNoA11yViolations(page)
    await page.keyboard.press("Escape")
    await expect(details).toBeHidden()

    await page
      .getByRole("radio", { name: "Немає з'єднання", exact: true })
      .first()
      .click()
    await selectPage(page)
    await button(page, "Позначити оплаченими").click()
    await confirm.getByRole("button", { name: "Позначити 10 рахунків" }).click()
    await expect(
      toast(page, "Не вдалося виконати: Немає з'єднання з сервером"),
    ).toBeVisible()
    await expect(confirm).toBeVisible()
    await confirm.getByRole("button", { name: "Не виконувати" }).click()
    await expect(confirm).toBeHidden()

    await button(page, "Видалити").click()
    const remove = page.getByRole("alertdialog", {
      name: "Видалити 10 рахунків?",
    })
    const submit = remove.getByRole("button", { name: "Видалити 10 рахунків" })
    await submit.click()
    const reason = remove.getByRole("textbox")
    await expect(reason).toHaveAttribute("aria-invalid", "true")
    await expect(reason).toBeFocused()
    await reason.fill("Дублікати")
    await submit.click()
    await expect(toast(page, "Готово: 10")).toBeVisible()
    await expect(tab(page, /^Усі/)).toHaveAccessibleName(/47/)
  })

  test("закріплення: рядок угорі, фокус за записом, межа проекту", async ({
    page,
  }) => {
    await open(page)
    const pin = (number: string) => button(page, `Закріпити вгорі: ${number}`)
    for (const number of ["Р-0005", "Р-0003", "Р-0007"]) {
      await pin(number).click()
      await expect(pin(number)).toHaveAttribute("aria-pressed", "true")
      await expect(pin(number)).not.toHaveAttribute("aria-busy", "true")
    }
    await expect(pin("Р-0007")).toBeFocused()
    await expect(
      page.getByRole("button", { name: /^Закріпити вгорі: / }).first(),
    ).toHaveAccessibleName("Закріпити вгорі: Р-0005")

    await pin("Р-0009").click()
    await expect(toast(page, "Закріпити можна до 3 рахунків")).toBeVisible()
    await expect(pin("Р-0009")).toHaveAttribute("aria-pressed", "false")
  })

  for (const width of [390, 1440])
    test(`вибір запису ${String(width)}: пошук, «Створити», збій із повтором`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await open(page)
      // За роллю: поки список зникає, ту саму назву має і його вікно.
      const field = page.getByRole("combobox", {
        name: "Клієнт рахунку",
        exact: true,
      })
      const search = page.getByRole("combobox", {
        name: "Пошук: Клієнт рахунку",
      })
      await field.click()
      await expect(
        page.getByText("Показано 20 з 48. Уточніть пошук."),
      ).toBeVisible()
      await expectNoA11yViolations(page)
      await search.fill("Нова фірма")
      await page.getByRole("option", { name: "Створити «Нова фірма»" }).click()
      await expect(field).toContainText("Нова фірма")
      await expect(search).toBeHidden()

      await page
        .getByRole("radiogroup", { name: "Відповідь довідника" })
        .getByRole("radio", { name: "Помилка", exact: true })
        .click()
      await field.click()
      await expect(
        page.getByText("Не вдалося завантажити варіанти"),
      ).toBeVisible()
      await expect(button(page, "Спробувати ще")).toBeVisible()
    })
})
