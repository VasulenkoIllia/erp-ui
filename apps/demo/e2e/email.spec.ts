import { expect, test, type Page } from "@playwright/test"

import {
  expectNoA11yViolations,
  expectNoHorizontalScroll,
  openWith,
  USERS,
} from "./helpers"

/** Листи (UI12, PF08, ADR-0128): композер, порожні місця, шаблони компанії, листи в бренді, повтор у стрічці. */
const PAGE = "/#/email"

const composer = (page: Page) => page.getByTestId("email-composer")
const templates = (page: Page) => page.getByTestId("message-templates")
const bodyField = (page: Page) =>
  composer(page).getByRole("textbox", { name: "Текст листа" })
const subjectField = (page: Page) =>
  composer(page).getByRole("textbox", { name: "Тема" })
const send = (page: Page) =>
  composer(page).getByRole("button", { name: "Надіслати", exact: true })
const blanks = (page: Page) =>
  composer(page).getByRole("region", { name: "Порожні місця в листі" })

const openPage = async (
  page: Page,
  user: string = USERS.accountant,
): Promise<void> => {
  await openWith(page, {}, PAGE, { user })
  await expect(bodyField(page)).toHaveAttribute("contenteditable", "true")
}

const pick = async (page: Page, menu: string, option: RegExp | string) => {
  await composer(page)
    .getByRole("combobox", { name: menu, exact: true })
    .click()
  await page.getByRole("option", { name: option }).click()
}

const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text })

test.describe("композер листа", () => {
  test("порожня змінна видна одразу й не дає надіслати, доки її не заповнять", async ({
    page,
  }) => {
    await openPage(page)
    await pick(page, "Шаблон", /Рахунок клієнту/)
    await expect(subjectField(page)).toHaveValue(
      "Рахунок РФ-2026-0042 від ТОВ «Зоряна логістика»",
    )
    // Шаблон замінив лист: фокус лишається на кнопці, а не губиться (WCAG 2.4.3).
    await expect(
      composer(page).getByRole("combobox", { name: "Шаблон", exact: true }),
    ).toBeFocused()
    await expect(bodyField(page)).toContainText("83 400,00")
    // Видно до першого натискання «Надіслати».
    await expect(blanks(page)).toContainText("Номер договору")
    await expect(
      bodyField(page).locator('[data-slot="rich-text-token"]'),
    ).toBeVisible()
    await expectNoA11yViolations(page)

    await send(page).click()
    await expect(
      composer(page).getByText("Заповніть 1 порожнє місце або приберіть його"),
    ).toBeVisible()
    await expect(toast(page, "Лист надсилається")).toHaveCount(0)

    await blanks(page)
      .getByRole("textbox", { name: "Номер договору" })
      .fill("Д-17")
    await blanks(page)
      .getByRole("button", { name: "Підставити: Номер договору" })
      .click()
    await expect(blanks(page)).toBeHidden()
    await expect(bodyField(page)).toContainText("за договором Д-17.")
    await send(page).click()
    await expect(toast(page, "Лист надсилається")).toBeVisible()
    await expect(subjectField(page)).toHaveValue("")
    await expect(bodyField(page)).toHaveText("")
    // Форма порожня, а не початкова, і без помилок у ще не заповнених полях.
    await expect(composer(page).getByText("Напишіть текст листа")).toBeHidden()
    await send(page).click()
    await expect(
      composer(page).getByText("Вкажіть хоча б одну адресу"),
    ).toBeVisible()
  })

  test("отримувачі: кома, вставлення кількох адрес, хибна адреса лишається в полі", async ({
    page,
  }) => {
    await openPage(page)
    const to = composer(page).getByRole("combobox", { name: "Кому" })
    await to.click()
    await to.pressSequentially("buh@zoria.example,")
    await expect(composer(page).getByText("buh@zoria.example")).toBeVisible()
    await expect(to).toHaveValue("")
    await to.fill("не адреса")
    await subjectField(page).fill("Акт")
    await bodyField(page).click()
    await page.keyboard.type("Доброго дня", { delay: 10 })
    await send(page).click()
    await expect(
      composer(page).getByText("Перевірте адресу: не адреса"),
    ).toBeVisible()
    await expect(to).toBeFocused()
    await expect(to).toHaveValue("не адреса")
    // Escape прибирає список, а не отримувачів.
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")
    await expect(composer(page).getByText("buh@zoria.example")).toBeVisible()
  })

  test("копія: кнопка відкриває поле й віддає йому фокус", async ({ page }) => {
    await openPage(page)
    await composer(page)
      .getByRole("button", { name: "Прихована копія" })
      .click()
    await expect(
      composer(page).getByRole("combobox", { name: "Прихована копія" }),
    ).toBeFocused()
  })

  test("готова відповідь і змінна стають на місце курсора", async ({
    page,
  }) => {
    await openPage(page)
    await bodyField(page).click()
    await page.keyboard.type("Сума: . Дякуємо", { delay: 10 })
    for (let step = 0; step < ". Дякуємо".length; step += 1)
      await page.keyboard.press("ArrowLeft")
    await pick(page, "Вставити змінну", /Сума/)
    await expect(bodyField(page)).toContainText(/Сума: 83.400,00.₴\. Дякуємо/)
    await expect(bodyField(page)).toBeFocused()
    await pick(page, "Готова відповідь", /Години роботи/)
    await expect(bodyField(page)).toContainText("з 9:00 до 18:00")
  })

  test("шаблон не затирає написаного без підтвердження", async ({ page }) => {
    await openPage(page)
    await subjectField(page).fill("Моя тема")
    await pick(page, "Шаблон", /Подяка за оплату/)
    const dialog = page.getByRole("alertdialog", {
      name: "Замінити лист шаблоном?",
    })
    await dialog.getByRole("button", { name: "Скасувати" }).click()
    await expect(subjectField(page)).toHaveValue("Моя тема")
    await pick(page, "Шаблон", /Подяка за оплату/)
    await dialog.getByRole("button", { name: "Замінити" }).click()
    await expect(subjectField(page)).toHaveValue("Дякуємо за оплату")
  })

  test("сервер відмовив: причина над кнопкою, лист лишається", async ({
    page,
  }) => {
    await openPage(page)
    await page.getByRole("radio", { name: "Відмовляє" }).click()
    await pick(page, "Шаблон", /Подяка за оплату/)
    await send(page).click()
    await expect(composer(page).getByRole("alert")).toBeVisible()
    await expect(subjectField(page)).toHaveValue("Дякуємо за оплату")
    // Кнопка, прокручена під липку панель, — не вада розміру (target-size).
    await page.mouse.move(0, 0)
    await page.evaluate(() => {
      window.scrollTo(0, 0)
    })
    await expect(page.locator('[data-slot="tooltip-content"]')).toHaveCount(0)
    await expectNoA11yViolations(page)
  })

  test("перегляд: лист із підписом і назвою компанії, скриптів кадр не виконує", async ({
    page,
  }) => {
    await openPage(page)
    await pick(page, "Шаблон", /Подяка за оплату/)
    await composer(page).getByRole("tab", { name: "Перегляд" }).click()
    const frame = composer(page).locator("iframe")
    await expect(frame).toHaveAttribute("sandbox", /^(?!.*allow-scripts)/)
    const letter = frame.contentFrame()
    await expect(letter.getByText("Кошти надійшли, дякуємо.")).toBeVisible()
    await expect(letter.getByText("Олена Коваль")).toBeVisible()
    await expect(
      letter.getByText("Зоряна логістика", { exact: true }),
    ).toBeVisible()
    await composer(page).getByRole("tab", { name: "Лист", exact: true }).click()
    await expect(subjectField(page)).toHaveValue("Дякуємо за оплату")
  })
})

test.describe("шаблони компанії", () => {
  test("новий шаблон: невідома змінна видна, збережений — у композері", async ({
    page,
  }) => {
    await openPage(page)
    await templates(page)
      .getByRole("button", { name: "Новий шаблон листа" })
      .click()
    const form = page.getByRole("dialog", { name: "Новий шаблон листа" })
    await form.getByRole("textbox", { name: "Назва" }).fill("Нагадування")
    await form
      .getByRole("textbox", { name: "Тема" })
      .fill("Нагадування {numbr}")
    const text = form.getByRole("textbox", { name: "Текст" })
    await text.click()
    await page.keyboard.type("Чекаємо на оплату.", { delay: 10 })
    await form.getByRole("button", { name: "Зберегти" }).click()
    await expect(
      form.getByText("Для цих записів немає змінної {numbr}", { exact: true }),
    ).toBeVisible()
    await expectNoA11yViolations(page)
    await form.getByRole("textbox", { name: "Тема" }).fill("Нагадування")
    await form.getByRole("button", { name: "Зберегти" }).click()
    await expect(toast(page, "Шаблон збережено")).toBeVisible()
    await expect(form).toBeHidden()
    await expect(
      templates(page).getByRole("button", { name: "Змінити «Нагадування»" }),
    ).toBeVisible()
    await pick(page, "Шаблон", /^Нагадування/)
    await expect(subjectField(page)).toHaveValue("Нагадування")
  })

  test("відповідь для будь-яких записів зі змінною компанії змінюється", async ({
    page,
  }) => {
    await openPage(page)
    await templates(page).getByRole("tab", { name: "Готові відповіді" }).click()
    await templates(page)
      .getByRole("button", { name: "Змінити «Наші реквізити»" })
      .click()
    const form = page.getByRole("dialog")
    await form.getByRole("textbox", { name: "Назва" }).fill("Реквізити")
    await form.getByRole("button", { name: "Зберегти" }).click()
    await expect(toast(page, "Шаблон збережено")).toBeVisible()
    await expect(form).toBeHidden()
  })

  test("повтор назви: помилка біля назви", async ({ page }) => {
    await openPage(page)
    await templates(page).getByRole("tab", { name: "Готові відповіді" }).click()
    await templates(page)
      .getByRole("button", { name: "Нова готова відповідь" })
      .click()
    const form = page.getByRole("dialog", { name: "Нова готова відповідь" })
    const name = form.getByRole("textbox", { name: "Назва" })
    await name.fill("Години роботи")
    await form.getByRole("textbox", { name: "Текст" }).click()
    await page.keyboard.type("Щодня.", { delay: 10 })
    await form.getByRole("button", { name: "Зберегти" }).click()
    await expect(name).toHaveAttribute("aria-invalid", "true")
    await expect(
      form.getByText("Таке значення вже є в іншого запису", { exact: true }),
    ).toBeVisible()
  })

  test("видалення: з підтвердженням, шаблон зникає", async ({ page }) => {
    await openPage(page)
    await templates(page)
      .getByRole("button", { name: "Видалити «Подяка за оплату»" })
      .click()
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Видалити шаблон" })
      .click()
    await expect(toast(page, "Шаблон видалено")).toBeVisible()
    await expect(templates(page).getByText("Подяка за оплату")).toBeHidden()
  })

  test("керівник відділу лише дивиться", async ({ page }) => {
    await openPage(page, USERS.lead)
    await expect(
      templates(page).getByText("Рахунок клієнту", { exact: true }),
    ).toBeVisible()
    await expect(
      templates(page).getByRole("button", { name: /^Видалити/ }),
    ).toHaveCount(0)
  })

  for (const [scenario, seen] of [
    ["error", "Спробувати"],
    ["empty", "Шаблонів листів ще немає"],
  ] as const)
    test(`сценарій ${scenario}: розділ і меню шаблонів кажуть, що сталось`, async ({
      page,
    }) => {
      await page.addInitScript(
        (value) => {
          localStorage.setItem("erp-ui:mock-scenarios", value)
        },
        JSON.stringify({
          global: "success",
          resources: { "message-templates": scenario },
        }),
      )
      await openPage(page)
      await expect(templates(page).getByText(seen).first()).toBeVisible({
        timeout: 15_000,
      })
      await composer(page)
        .getByRole("combobox", { name: "Шаблон", exact: true })
        .click()
      await expect(
        page.getByRole("dialog", { name: "Шаблон" }).getByText(seen),
      ).toBeVisible({ timeout: 15_000 })
      await expectNoA11yViolations(page)
    })
})

test("листи компанії: вид і мова змінюють лист", async ({ page }) => {
  await openPage(page)
  const section = page.getByTestId("system-letters")
  const letter = section.locator("iframe").contentFrame()
  await expect(letter.getByRole("link").first()).toBeVisible()
  await section.getByRole("combobox", { name: "Лист", exact: true }).click()
  await page.getByRole("option", { name: "Вхід", exact: true }).click()
  await expect(letter.getByText("482 913")).toBeVisible()
  await section.getByRole("combobox", { name: "Мова листа" }).click()
  await page.getByRole("option", { name: "English" }).click()
  await expect(letter.getByText(/10 minutes/)).toBeVisible()
})

for (const width of [360, 768, 1440])
  test(`без горизонтального скролу на ${String(width)}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await openPage(page)
    await pick(page, "Шаблон", /Рахунок клієнту/)
    await expect(blanks(page)).toBeVisible()
    await expectNoHorizontalScroll(page)
    await expectNoA11yViolations(page)
  })

test("темна тема й німецька: контраст і тексти", async ({ page }) => {
  await openWith(page, { theme: "dark", language: "de" }, PAGE)
  await expect(
    composer(page).getByRole("button", { name: "Senden", exact: true }),
  ).toBeVisible()
  await expectNoA11yViolations(page)
})

test("стрічка: «Надіслати ще раз» біля ненадісланого повідомлення", async ({
  page,
}) => {
  await openWith(page, {}, "/#/timeline")
  const entry = page
    .getByTestId("timeline-full")
    .locator('[data-slot="timeline-entry"]')
    .filter({ hasText: "Рахунок у вкладенні." })
  await expect(entry).toContainText("Не надіслано")
  await entry.getByRole("button", { name: "Надіслати ще раз" }).click()
  await expect(
    entry.getByRole("button", { name: "Надіслати ще раз" }),
  ).toHaveCount(0)
  await expect(entry).not.toContainText("Не надіслано")
  await expectNoA11yViolations(page)
})
