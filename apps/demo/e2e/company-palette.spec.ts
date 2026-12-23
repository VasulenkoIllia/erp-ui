import { expect, test, type Page } from "@playwright/test"

import {
  chooseInSubmenu,
  expectNoA11yViolations,
  expectNoHorizontalScroll,
  openWith,
  STORAGE_KEY,
  topbarUserMenu,
} from "./helpers"

/**
 * Палітра компанії на вході кіта (ADR-0123): особистим вибором людини не стає, з першого кадру видна запам'ятована,
 * «Як у компанії» повертає до неї. Сервер — моки демо: профіль компанії й вподобання в localStorage.
 */
const PREFERENCES_KEY = "erp-ui:mock-preferences:u-olena"
const COMPANY_KEY = "erp-ui:mock-company:zoriana"

const html = (page: Page) => page.locator("html")

/** Адміністратор обрав палітру для компанії. */
const setCompanyPalette = (page: Page, palette: string) =>
  page.evaluate(
    ([key, value]) => {
      localStorage.setItem(key, JSON.stringify({ palette: value }))
    },
    [COMPANY_KEY, palette] as const,
  )

/** Відкрити застосунок ще раз і дочекатися палітри. */
async function reopen(page: Page, palette: string) {
  await page.reload()
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  await expect(html(page)).toHaveAttribute("data-palette", palette)
}

/** Сервер зберіг, які значення людина обрала сама. */
const expectChosen = (page: Page, chosen: string[]) =>
  expect
    .poll(() =>
      page.evaluate((key) => {
        const saved = JSON.parse(localStorage.getItem(key) ?? "{}") as {
          chosen?: string[]
        }
        return saved.chosen
      }, PREFERENCES_KEY),
    )
    .toEqual(chosen)

/** Інший пристрій тієї самої людини: у браузері немає нічого, крім сесії й даних мок-сервера. */
const forgetBrowser = (page: Page) =>
  page.evaluate(
    (keys) => {
      for (const key of keys) localStorage.removeItem(key)
    },
    [STORAGE_KEY, "erp-ui:preferences-confirmed", "erp-ui:brand-palette"],
  )

async function openWithCompanyPalette(page: Page, palette: string) {
  await openWith(page, {})
  await setCompanyPalette(page, palette)
  await reopen(page, palette)
}

test.describe("палітра компанії", () => {
  test("наступне відкриття — з першого кадру без типової", async ({ page }) => {
    await openWithCompanyPalette(page, "teal")
    // Кожна палітра від початку документа: проміжна «sapphire» і є блиманням.
    await page.addInitScript(() => {
      const seen: (string | undefined)[] = []
      Object.assign(window, { __palettes: seen })
      new MutationObserver(() => {
        seen.push(document.documentElement.dataset.palette)
      }).observe(document, { attributeFilter: ["data-palette"], subtree: true })
    })
    // Відповіді, від яких залежить палітра: після останньої з них вона вже не зміниться.
    const answers = ["auth/methods", "company", "me/preferences"].map((path) =>
      page.waitForResponse((response) =>
        new URL(response.url()).pathname.endsWith(`/${path}`),
      ),
    )
    await reopen(page, "teal")
    await Promise.all(answers)
    await expect(topbarUserMenu(page)).toBeVisible()
    const seen = await page.evaluate(
      () => (window as unknown as { __palettes: string[] }).__palettes,
    )
    expect([...new Set(seen)]).toEqual(["teal"])
  })

  test("людина змінила тему — і далі йде за палітрою компанії", async ({
    page,
  }) => {
    await openWithCompanyPalette(page, "teal")
    await topbarUserMenu(page).click()
    await page.getByRole("menuitemradio", { name: "Темна" }).click()
    await expectChosen(page, ["theme"])

    await setCompanyPalette(page, "terracotta")
    await forgetBrowser(page)
    await reopen(page, "terracotta")
    await expect(html(page)).toHaveClass(/\bdark\b/)
  })

  test("«Як у компанії» повертає від своєї палітри й тримається на іншому пристрої", async ({
    page,
  }) => {
    await openWithCompanyPalette(page, "teal")
    await topbarUserMenu(page).click()
    await chooseInSubmenu(page, /Палітра/, "Графіт")
    await expect(html(page)).toHaveAttribute("data-palette", "graphite")
    await expectChosen(page, ["palette"])

    await chooseInSubmenu(page, /Палітра/, "Як у компанії")
    await expect(html(page)).toHaveAttribute("data-palette", "teal")
    await expectNoA11yViolations(page)
    await expectChosen(page, [])

    await forgetBrowser(page)
    await reopen(page, "teal")
  })

  // Підказка адміністраторові зі своєю палітрою (ADR-0124): форма реквізитів і крок майстра модуля A1.
  const note = (page: Page) => page.locator('[data-slot="own-palette-note"]')
  const showCompanyPalette = (page: Page) =>
    note(page).getByRole("button", { name: "Показувати мені палітру компанії" })

  test("у реквізитах адміністратор бачить, що в нього своя палітра, і вмикає палітру компанії", async ({
    page,
  }) => {
    await openWithCompanyPalette(page, "teal")
    await page.goto("/#/m/A1/company")
    const palette = page.getByRole("combobox", { name: "Палітра компанії" })
    await expect(palette).toBeVisible()
    await expect(note(page)).toBeHidden()

    await topbarUserMenu(page).click()
    await chooseInSubmenu(page, /Палітра/, "Графіт")
    // Перше натискання закриває підменю, друге — меню.
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")
    await expect(page.getByRole("menu")).toHaveCount(0)
    await expectChosen(page, ["palette"])
    await expect(note(page)).toContainText("У вас своя палітра: Графіт")
    await expectNoA11yViolations(page)

    // Інша палітра для всіх: у себе адміністратор змін не бачить, доки не натисне кнопку.
    await palette.click()
    await page.getByRole("option", { name: "Теракота" }).click()
    await page.getByRole("button", { name: "Зберегти", exact: true }).click()
    await expect(
      page.locator("[data-sonner-toast]").filter({ hasText: "збережено" }),
    ).toBeVisible()
    await expect(html(page)).toHaveAttribute("data-palette", "graphite")

    await showCompanyPalette(page).click()
    await expect(html(page)).toHaveAttribute("data-palette", "terracotta")
    await expect(note(page)).toBeHidden()
    await expect(palette).toBeFocused()
    await expectChosen(page, [])
  })

  test("у майстрі першого запуску — та сама підказка, на телефоні вміщається", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await openWith(page, { palette: "graphite" }, "/#/m/A1/setup")
    await page.getByLabel("ЄДРПОУ").fill("32855961")
    await page.getByRole("button", { name: "Далі", exact: true }).click()
    await expect(note(page)).toContainText("У вас своя палітра: Графіт")
    await expectNoHorizontalScroll(page)
    await showCompanyPalette(page).click()
    await expect(note(page)).toBeHidden()
    await expect(
      page.getByRole("combobox", { name: "Палітра компанії" }),
    ).toBeFocused()
  })
})
