import { expect, test, type Page } from "@playwright/test"

import {
  confirmWithPassword,
  expectNoA11yViolations,
  expectNoHorizontalScroll,
  openWith,
} from "./helpers"

/**
 * Легкий набір, вхід і безпека (ADR-0119): пароль ще раз, крок коду, застосунок кодів, де виконано вхід, автовихід.
 * Сервер — у сторінці (apps/demo/src/pages/light-access-model.ts), вхід кіта не потрібен.
 */
const PAGE = "/#/light-access"
const DEMO_PASSWORD = "demo-password-12"

const open = (page: Page, seed = {}) =>
  openWith(page, seed, PAGE, { user: null })
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" })
const status = (page: Page, text: string) =>
  page.getByRole("status").filter({ hasText: text })

test.describe("легкий набір: вхід і безпека", () => {
  for (const { width, theme } of [
    { width: 360, theme: "light" },
    { width: 768, theme: "dark" },
    { width: 1440, theme: "light" },
  ] as const)
    test(`сторінка й вікна ${String(width)} ${theme}: без прокрутки вбік і зауважень axe`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await open(page, { theme })
      await expectNoHorizontalScroll(page)
      await expectNoA11yViolations(page)

      await button(page, "Показати пароль зі сховища").click()
      const reauth = page.getByRole("dialog", { name: "Підтвердьте, що це ви" })
      await expect(reauth).toBeVisible()
      await expectNoA11yViolations(page)
      await reauth.getByRole("button", { name: "Скасувати" }).click()
      await expect(reauth).toBeHidden()

      await button(page, "Увімкнути").click()
      await confirmWithPassword(page, DEMO_PASSWORD)
      await expect(
        page.getByRole("img", { name: /QR-код для застосунку/ }),
      ).toBeVisible()
      await expectNoHorizontalScroll(page)
      await expectNoA11yViolations(page)
    })

  test("пароль ще раз: хибний — під полем, правильний — дію виконано; скасування", async ({
    page,
  }) => {
    await open(page)
    await button(page, "Показати пароль зі сховища").click()
    const reauth = page.getByRole("dialog", { name: "Підтвердьте, що це ви" })
    const password = reauth.getByLabel("Пароль", { exact: true })
    await password.fill("невірний")
    await password.press("Enter")
    await expect(password).toHaveAttribute("aria-invalid", "true")
    await expect(reauth.getByText("Поточний пароль не підходить")).toBeVisible()
    await expect(password).toBeFocused()
    await confirmWithPassword(page, DEMO_PASSWORD)
    await expect(status(page, "Дію виконано (демо).")).toBeVisible()

    await button(page, "Підтвердити лише паролем").click()
    await expect(reauth).toBeVisible()
    await expect(
      reauth.getByRole("button", { name: "Підтвердити кодом" }),
    ).toHaveCount(0)
    await page.keyboard.press("Escape")
    await expect(status(page, "Ви скасували підтвердження")).toBeVisible()
  })

  test("крок коду: відлік, «почніть спочатку», офлайн, резервний код", async ({
    page,
  }) => {
    await open(page)
    const code = page.getByRole("textbox", { name: "Код", exact: true })
    const alert = page.getByRole("alert")
    await code.fill("111111")
    await expect(alert).toContainText(/Спробуйте через 0:[0-3]\d/)
    const restart = button(page, "Почати спочатку")
    await restart.click()
    await expect(alert).toHaveCount(0)

    await code.fill("222222")
    await expect(alert).toHaveText("Забагато спроб. Почніть вхід спочатку.")
    await restart.click()

    await code.fill("333333")
    await expect(alert).toHaveText("Немає з'єднання з сервером")

    await button(page, "Резервний код").click()
    await code.fill("ab12-cd34")
    await code.press("Enter")
    await expect(status(page, "Вхід підтверджено (демо).")).toBeVisible()
  })

  test("застосунок кодів: увімкнути, резервні коди, вимкнути кодом", async ({
    page,
  }) => {
    await open(page)
    await button(page, "Увімкнути").click()
    await confirmWithPassword(page, DEMO_PASSWORD)
    const setup = page.getByRole("dialog", {
      name: "Застосунок-автентифікатор",
    })
    const setupCode = setup.getByRole("textbox")
    await setupCode.fill("000000")
    await expect(setup.getByText(/Код не підходить/)).toBeVisible()
    await setupCode.fill("123456")
    await expect(setup).toBeHidden()

    const backup = page.getByRole("dialog", { name: "Резервні коди" })
    await expect(backup.getByRole("listitem")).toHaveCount(6)
    await expectNoA11yViolations(page)
    const download = page.waitForEvent("download")
    await backup.getByRole("button", { name: "Завантажити" }).click()
    expect((await download).suggestedFilename()).toBe("backup-codes.txt")
    await backup.getByRole("button", { name: "Я зберіг коди" }).click()
    await expect(backup).toBeHidden()
    await expect(page.getByText("Увімкнено", { exact: true })).toBeVisible()

    await button(page, "Вимкнути").click()
    const reauth = page.getByRole("dialog", { name: "Підтвердьте, що це ви" })
    await reauth.getByRole("button", { name: "Підтвердити кодом" }).click()
    await reauth.getByRole("textbox").fill("123456")
    await reauth
      .getByRole("button", { name: "Підтвердити", exact: true })
      .click()
    await expect(reauth).toBeHidden()
    await expect(page.getByText("Вимкнено", { exact: true })).toBeVisible()
  })

  test("де виконано вхід: вийти на пристрої, на інших, збій, без права", async ({
    page,
  }) => {
    await open(page)
    const list = page.getByRole("list", { name: "Де ви увійшли" })
    const view = (name: string) =>
      page
        .getByRole("radiogroup", { name: "Стан списку" })
        .getByRole("radio", { name, exact: true })
        .click()

    await view("Збій виходу")
    const phone = page.getByRole("button", {
      name: "Вийти на пристрої: Safari, iOS",
    })
    await phone.click()
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(1)
    await expect(list.getByRole("listitem")).toHaveCount(3)

    await view("Без права")
    await expect(
      page.getByRole("button", { name: /Safari, iOS$/ }),
    ).toHaveAttribute("aria-disabled", "true")

    await view("Свої")
    await phone.click()
    await expect(list.getByRole("listitem")).toHaveCount(2)
    await button(page, "Вийти на інших пристроях").click()
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Вийти на інших пристроях" })
      .click()
    await expect(page.getByText("Інших активних сесій немає.")).toBeVisible()
    await expect(list.getByRole("listitem")).toHaveCount(1)
  })

  test("автовихід: попередження, продовжити, вийти, вихід не вдався", async ({
    page,
  }) => {
    await open(page)
    const session = button(page, "Сесія закінчується")
    const warning = page.getByRole("alertdialog", {
      name: "Сесія скоро закінчиться",
    })
    await session.click()
    await expect(warning).toContainText(/Через (1:00|0:5\d)/)
    await expectNoA11yViolations(page)
    await warning.getByRole("button", { name: "Продовжити роботу" }).click()
    await expect(status(page, "Роботу продовжено (демо).")).toBeVisible()
    await expect(warning).toBeHidden()

    await session.click()
    await warning.getByRole("button", { name: "Вийти" }).click()
    await expect(status(page, "Ви вийшли (демо).")).toBeVisible()
  })
})
