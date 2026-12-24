import { expect, test, type Page } from "@playwright/test"

import {
  chooseLanguage,
  expectNoA11yViolations,
  expectNoHorizontalScroll,
  openWith,
} from "./helpers"

/**
 * Модулі кіта російською й німецькою (ADR-0110, доповнення 09.12.2026): сторінки модулів беруть рядки модуля
 * мовою інтерфейсу, а не запасну українську; підписи модуля в меню теж. Довші підписи не ламають сторінку на
 * телефоні й планшеті.
 */
const PAGES = {
  invoices: "/#/m/K2/invoices",
  invoice: "/#/m/K2/invoices/inv-zoriana-03",
  contacts: "/#/m/B1/contacts",
  orders: "/#/m/B3/orders",
} as const

/** Заголовок сторінки мовою інтерфейсу: список — назва цілком, картка рахунку — назва перед номером. */
const HEADINGS = {
  ru: {
    invoices: /^Счета клиентам$/,
    invoice: /^Счёт /,
    contacts: /^Контакты$/,
    orders: /^Заказы$/,
  },
  de: {
    invoices: /^Kundenrechnungen$/,
    invoice: /^Rechnung /,
    contacts: /^Kontakte$/,
    orders: /^Aufträge$/,
  },
} as const

const heading = (page: Page) => page.getByRole("heading", { level: 1 })

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-08T10:00:00Z") })
})

test.describe("модулі кіта російською й німецькою: axe", () => {
  for (const language of ["ru", "de"] as const)
    for (const width of [360, 768] as const)
      for (const name of Object.keys(PAGES) as (keyof typeof PAGES)[])
        test(`${language} ${width}px ${name}`, async ({ page }) => {
          await page.setViewportSize({ width, height: 900 })
          await openWith(page, { language }, PAGES[name])
          await expect(page.locator("html")).toHaveAttribute("lang", language)
          await expect(heading(page)).toHaveText(HEADINGS[language][name])
          await expectNoA11yViolations(page)
          await expectNoHorizontalScroll(page)
        })
})

test.describe("модулі кіта російською й німецькою: поведінка", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  // Помічник обирає мову з українського меню, тож кожна мова — з української сторінки.
  for (const [language, title] of [
    ["Русский", "Счета клиентам"],
    ["Deutsch", "Kundenrechnungen"],
  ] as const)
    test(`«${language}» на відкритій сторінці модуля змінює рядки модуля й пункт меню`, async ({
      page,
    }) => {
      await openWith(page, {}, PAGES.invoices)
      await expect(heading(page)).toHaveText("Рахунки клієнтам")
      await chooseLanguage(page, language)
      await expect(heading(page)).toHaveText(title)
      // Пункт меню модуля, а не хлібні крихти з тією самою назвою.
      await expect(
        page.locator(
          'a[data-slot="sidebar-menu-button"][href="#/m/K2/invoices"]',
        ),
      ).toHaveAccessibleName(title)
    })
})
