import { expect, test, type Page } from "@playwright/test"

import {
  chooseInSubmenu,
  expectNoA11yViolations,
  expectNoHorizontalScroll,
  openWith,
} from "./helpers"

/**
 * Легкий набір, палітра проекту (ADR-0121): адміністратор обирає палітру для всіх, людина повертається до неї зі своєї,
 * наступне відкриття не блимає. Сервер — у сторінці (apps/demo/src/pages/light-appearance-model.ts), без входу кіта.
 */
const PAGE = "/#/light-appearance"

/** Перший розділ сторінки — робочий; далі той самий без права. */
const section = (page: Page) =>
  page.locator('[data-slot="project-palette"]').first()
const tile = (page: Page, name: string) =>
  section(page).getByRole("radio", { name, exact: true })
const saveButton = (page: Page) =>
  section(page).getByRole("button", { name: "Зберегти для всіх" })
const palette = (page: Page) => page.locator("html")
/** Палітра в меню людини; вибір меню не закриває, тож удруге його вже відкрито. */
async function choosePersonPalette(page: Page, name: string) {
  if (!(await page.getByRole("menu").first().isVisible()))
    await page
      .getByRole("button", { name: "Меню користувача: Леся Гончар" })
      .click()
  await chooseInSubmenu(page, /Палітра/, name)
}

async function open(page: Page, seed = {}) {
  await openWith(page, seed, PAGE, { user: null })
  // «Сервер» відповів: замість скелетона — вибір.
  await expect(tile(page, "Сапфір")).toBeVisible()
}

async function saveForEveryone(page: Page, name: string) {
  await tile(page, name).click()
  await saveButton(page).click()
  await expect(
    page.locator("[data-sonner-toast]").filter({
      hasText: "Палітру проекту збережено",
    }),
  ).toBeVisible()
}

test.describe("легкий набір: палітра проекту", () => {
  for (const { width, theme } of [
    { width: 360, theme: "light" },
    { width: 768, theme: "dark" },
    { width: 1440, theme: "light" },
  ] as const)
    test(`сторінка й примірка ${String(width)} ${theme}: без прокрутки вбік і зауважень axe`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await open(page, { theme, palette: "graphite" })
      await expectNoHorizontalScroll(page)
      await expectNoA11yViolations(page)

      await tile(page, "Теракота").click()
      await expect(palette(page)).toHaveAttribute("data-palette", "terracotta")
      await expect(
        section(page).getByRole("button", { name: "Скасувати" }),
      ).toBeVisible()
      await expectNoHorizontalScroll(page)
      await expectNoA11yViolations(page)
    })

  test("примірка — лише до «Скасувати» чи переходу на іншу сторінку", async ({
    page,
  }) => {
    await open(page)
    await tile(page, "Індиго").click()
    await expect(palette(page)).toHaveAttribute("data-palette", "indigo")
    await section(page).getByRole("button", { name: "Скасувати" }).click()
    await expect(palette(page)).toHaveAttribute("data-palette", "sapphire")
    await expect(tile(page, "Сапфір")).toBeFocused()

    await page.keyboard.press("ArrowRight")
    await expect(palette(page)).toHaveAttribute("data-palette", "graphite")
    await page
      .getByRole("navigation", { name: "Основна навігація" })
      .getByRole("link", { name: "Іконки" })
      .click()
    await expect(palette(page)).toHaveAttribute("data-palette", "sapphire")
  })

  test("збережена палітра проекту видна з першого кадру наступного відкриття", async ({
    page,
  }) => {
    await open(page)
    await saveForEveryone(page, "Бірюза")
    // Кожне значення атрибута від початку документа: проміжна «sapphire» і є блиманням.
    await page.addInitScript(() => {
      const seen: (string | null)[] = []
      Object.assign(window, { __palettes: seen })
      new MutationObserver(() => {
        const next = document.documentElement.getAttribute("data-palette")
        if (seen.at(-1) !== next) seen.push(next)
      }).observe(document, {
        attributes: true,
        attributeFilter: ["data-palette"],
        subtree: true,
      })
    })
    await page.reload()
    await expect(tile(page, "Бірюза")).toBeChecked()
    expect(
      await page.evaluate(
        () => (window as unknown as { __palettes: string[] }).__palettes,
      ),
    ).toEqual(["teal"])
  })

  test("своя палітра сильніша: адміністратор повертається кнопкою, людина — «Як у проекті» в меню", async ({
    page,
  }) => {
    await open(page, { palette: "graphite" })
    await saveForEveryone(page, "Бірюза")
    await expect(palette(page)).toHaveAttribute("data-palette", "graphite")
    await section(page)
      .getByRole("button", { name: "Показувати мені палітру проекту" })
      .click()
    await expect(palette(page)).toHaveAttribute("data-palette", "teal")
    await expect(section(page).getByText(/У вас своя палітра/)).toHaveCount(0)

    await choosePersonPalette(page, "Індиго")
    await expect(palette(page)).toHaveAttribute("data-palette", "indigo")
    await expect(
      section(page).getByText(/У вас своя палітра: Індиго/),
    ).toBeVisible()
    await choosePersonPalette(page, "Як у проекті")
    await expect(palette(page)).toHaveAttribute("data-palette", "teal")
  })

  test("відмова сервера: причина словами, вибір лишається", async ({
    page,
  }) => {
    await open(page)
    await page.getByRole("radio", { name: "Свій текст" }).click()
    await tile(page, "Бірюза").click()
    await saveButton(page).click()
    await expect(section(page).getByRole("alert")).toHaveText(
      "Не вдалося зберегти: Палітру можна змінювати раз на добу",
    )
    await expect(tile(page, "Бірюза")).toBeChecked()

    await page.getByRole("radio", { name: "Немає з'єднання" }).click()
    await saveButton(page).click()
    await expect(section(page).getByRole("alert")).toContainText("з'єднання")
    await expect(palette(page)).toHaveAttribute("data-palette", "teal")
  })
})
