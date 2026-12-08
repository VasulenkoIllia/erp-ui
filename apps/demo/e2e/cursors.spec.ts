import { expect, test, type Locator, type Page } from "@playwright/test"

import {
  expectNoA11yViolations,
  expectNoHorizontalScroll,
  openWith,
} from "./helpers"

/**
 * Курсори (ADR-0107): курсор, який людина бачить над елементом. Звіряємо курсор елемента під серединою
 * зразка, а не самого зразка: вимкнена кнопка не ловить мишу, і над нею видно курсор того, що під нею.
 */
const PAGE = "/#/cursors"
const WIDTHS = [390, 768, 1440] as const
const THEMES = ["light", "dark"] as const
const HEIGHT = 900
/** Зразків на сторінці, поки меню й список закриті: тест не має пройти на порожній сторінці. */
const SAMPLES = 33

/** Зразки з `data-cursor` всередині `scope`, над якими видно не той курсор: «назва: чекали → бачимо». */
function wrongSamples(page: Page, scope: string): Promise<string[]> {
  return page.evaluate((selector) => {
    const wrong: string[] = []
    const samples = document.querySelectorAll<HTMLElement>(
      `${selector} [data-cursor]`,
    )
    for (const sample of samples) {
      // elementFromPoint бачить лише видиму частину сторінки.
      sample.scrollIntoView({ block: "center", inline: "center" })
      const box = sample.getBoundingClientRect()
      const under = document.elementFromPoint(
        box.left + box.width / 2,
        box.top + box.height / 2,
      )
      const seen = under ? getComputedStyle(under).cursor : "none"
      // auto над елементом без тексту під вказівником — та сама стрілка.
      const cursor = seen === "auto" ? "default" : seen
      if (cursor !== sample.dataset.cursor) {
        const name = (
          sample.getAttribute("aria-label") ??
          sample.textContent ??
          ""
        ).trim()
        wrong.push(
          `${sample.tagName.toLowerCase()} «${name}»: ${sample.dataset.cursor ?? ""} → ${cursor}`,
        )
      }
    }
    return wrong
  }, scope)
}

/**
 * Доступні елементи з дією на сторінці, над якими видно не руку. Елемент, перекритий іншим, пропускаємо:
 * над ним людина бачить курсор того, що зверху. Рейка сайдбара свідомо показує зміну ширини.
 */
function withoutHand(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const OFF =
      ':disabled, [aria-disabled="true"], [data-disabled], [aria-readonly="true"], [data-readonly]'
    const ACTIONS =
      "button, summary, select, a[href], [role=button], [role=tab], [role=checkbox], [role=radio], [role=switch]"
    const wrong: string[] = []
    for (const el of document.querySelectorAll<HTMLElement>(ACTIONS)) {
      if (el.matches(OFF) || el.matches("[data-slot=sidebar-rail]")) continue
      el.scrollIntoView({ block: "center", inline: "center" })
      const box = el.getBoundingClientRect()
      if (box.width < 2 || box.height < 2) continue
      const under = document.elementFromPoint(
        box.left + box.width / 2,
        box.top + box.height / 2,
      )
      if (!under || !el.contains(under)) continue
      const cursor = getComputedStyle(under).cursor
      if (cursor !== "pointer") {
        const name = (
          el.getAttribute("aria-label") ??
          el.textContent ??
          ""
        ).trim()
        wrong.push(`${el.tagName.toLowerCase()} «${name}»: ${cursor}`)
      }
    }
    return wrong
  })
}

/** Курсор, який видно над серединою елемента. */
function cursorOver(target: Locator): Promise<string> {
  return target.evaluate((el) => {
    el.scrollIntoView({ block: "center", inline: "center" })
    const box = el.getBoundingClientRect()
    const under = document.elementFromPoint(
      box.left + box.width / 2,
      box.top + box.height / 2,
    )
    return under ? getComputedStyle(under).cursor : "none"
  })
}

test.describe("курсори: зразки сторінки", () => {
  for (const width of WIDTHS)
    for (const theme of THEMES)
      test(`${String(width)}px ${theme}: кожен зразок показує свій курсор`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: HEIGHT })
        await openWith(page, { theme }, PAGE)
        await expect(page.locator("main [data-cursor]")).toHaveCount(SAMPLES)
        expect(await wrongSamples(page, "main")).toEqual([])
      })

  test("пункти меню: доступний — рука, недоступний — стрілка", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: HEIGHT })
    await openWith(page, {}, PAGE)
    await page.getByRole("button", { name: "Дії", exact: true }).click()
    const menu = page.getByRole("menu")
    await expect(menu.locator("[data-cursor]")).toHaveCount(3)
    expect(await wrongSamples(page, "[role=menu]")).toEqual([])
  })

  test("пункти списку вибору: доступний — рука, недоступний — стрілка", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: HEIGHT })
    await openWith(page, {}, PAGE)
    await page
      .getByRole("combobox", { name: "Валюта", exact: true })
      .first()
      .click()
    const list = page.getByRole("listbox")
    await expect(list.locator("[data-cursor]")).toHaveCount(3)
    expect(await wrongSamples(page, "[role=listbox]")).toEqual([])
  })

  test("кнопка, недоступна з поясненням, показує причину при наведенні", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: HEIGHT })
    await openWith(page, {}, PAGE)
    await page.getByRole("button", { name: "Провести", exact: true }).hover()
    await expect(page.locator("[data-slot=tooltip-content]")).toHaveText(
      "Доступно для ролі Бухгалтер",
    )
  })

  test("телефон: без горизонтальної прокрутки, axe", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openWith(page, {}, PAGE)
    await expectNoHorizontalScroll(page)
    await expectNoA11yViolations(page)
  })
})

test.describe("курсори: рука на всьому, що натискається", () => {
  for (const path of ["/", "/#/primitives", "/#/forms"] as const)
    for (const width of [390, 1440] as const)
      test(`${path} ${String(width)}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: HEIGHT })
        await openWith(page, {}, path)
        expect(await withoutHand(page)).toEqual([])
      })
})

test("курсори: вимкнені поля вибору показують «заборонено»", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: HEIGHT })
  await openWith(page, {}, "/#/pickers")
  // Зразки «Вимкнено» сторінки «Вибір»: поле вибору запису й поле кількох значень.
  const fields = page.getByRole("combobox", { name: "Вимкнено", exact: true })
  await expect(fields).toHaveCount(2)
  for (const field of await fields.all()) {
    await expect(field).toBeDisabled()
    expect(await cursorOver(field)).toBe("not-allowed")
  }
})
