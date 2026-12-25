import { expect, test, type Page } from "@playwright/test"
import path from "node:path"

import { openWith, type AppearanceSeed } from "./helpers"

// Крок PF08b (ADR-0128): композер із порожнім місцем, перегляд у бренді, шаблони й форма, повтор у стрічці.
// Набір — для звіту кроку (SCREENSHOT_PAGES=email, SCREENSHOTS_DIR).
const repoRoot = path.resolve(import.meta.dirname, "../../..")
const shotsDir = path.resolve(
  repoRoot,
  process.env.SCREENSHOTS_DIR ?? "apps/demo/test-results/screenshots",
)
const HEIGHTS: Record<number, number> = { 390: 844, 768: 1024, 1440: 900 }
const THEMES = ["light", "dark"] as const
const WIDTHS = [390, 768, 1440] as const
const skip = () =>
  Boolean(process.env.SCREENSHOT_PAGES) &&
  !process.env.SCREENSHOT_PAGES?.split(",").includes("email")

/** Скорочений рух: вікна й меню на знімку вже на місці. */
async function shot(page: Page, name: string) {
  await page.mouse.move(0, 0)
  await page.screenshot({ path: path.join(shotsDir, `${name}.png`) })
}

for (const width of WIDTHS)
  for (const theme of THEMES)
    test(`@screenshots листи ${String(width)} ${theme}`, async ({ page }) => {
      test.skip(skip())
      const seed: AppearanceSeed = { palette: "sapphire", theme }
      const suffix = `${String(width)}-${theme}`
      await page.emulateMedia({ reducedMotion: "reduce" })
      await page.setViewportSize({ width, height: HEIGHTS[width] ?? 900 })
      await openWith(page, seed, "/#/email")
      const composer = page.getByTestId("email-composer")
      const body = composer.getByRole("textbox", { name: "Текст листа" })
      await expect(body).toHaveAttribute("contenteditable", "true")
      await composer
        .getByRole("combobox", { name: "Шаблон", exact: true })
        .click()
      const choice = page.getByRole("option", { name: /Рахунок клієнту/ })
      await expect(choice).toBeVisible()
      await shot(page, `pf08b-template-menu-${suffix}`)
      await choice.click()
      await expect(
        composer.getByRole("region", { name: "Порожні місця в листі" }),
      ).toBeVisible()
      await composer.evaluate((element) => {
        element.scrollIntoView()
        window.scrollBy(0, -80)
      })
      await shot(page, `pf08b-composer-${suffix}`)
      await composer.getByRole("tab", { name: "Перегляд" }).click()
      const letter = composer.locator("iframe")
      await expect(
        letter.contentFrame().getByText("Олена Коваль"),
      ).toBeVisible()
      await shot(page, `pf08b-preview-${suffix}`)

      const system = page.getByTestId("system-letters")
      await system.scrollIntoViewIfNeeded()
      await system.evaluate((element) => {
        element.scrollIntoView()
        window.scrollBy(0, -80)
      })
      await shot(page, `pf08b-invite-${suffix}`)

      const templates = page.getByTestId("message-templates")
      await templates.scrollIntoViewIfNeeded()
      await shot(page, `pf08b-templates-${suffix}`)
      await templates
        .getByRole("button", { name: "Змінити «Рахунок клієнту»" })
        .click()
      const form = page.getByRole("dialog", { name: "Шаблон листа" })
      await expect(
        form.getByRole("textbox", { name: "Текст" }),
      ).toHaveAttribute("contenteditable", "true")
      await shot(page, `pf08b-form-${suffix}`)

      await page.goto("about:blank")
      await openWith(page, seed, "/#/timeline")
      const entry = page
        .getByTestId("timeline-full")
        .locator('[data-slot="timeline-entry"]')
        .filter({ hasText: "Рахунок у вкладенні." })
      await entry.scrollIntoViewIfNeeded()
      await shot(page, `pf08b-resend-${suffix}`)
    })
