import { expect, type Locator, type Page } from "@playwright/test"

import {
  chooseInSubmenu,
  openAs,
  type AppearanceSeed,
} from "../../../registry/tools/e2e"

// Спільне з проектами — помічники кіта (елемент tools/e2e, у проекті — e2e/erp-ui.ts).
export {
  APPEARANCE_STORAGE_KEY as STORAGE_KEY,
  MOCK_SESSION_STORAGE_KEY as SESSION_KEY,
  cellOf,
  chooseInSubmenu,
  expectNoA11yViolations,
  expectNoHorizontalScroll,
  waitForMenuFocus,
  type AppearanceSeed,
} from "../../../registry/tools/e2e"

/** Користувачі мок-сервера демо (apps/demo/src/mocks/users.ts). */
export const USERS = {
  accountant: "u-olena",
  sales: "u-ivan",
  /** Керівник відділу: `users:read` і `roles:read` без `users:update` і `audit:read`. */
  lead: "u-taras",
  /** Адміністратор платформи поза компаніями: змінює політику безпеки (ADR-0036). */
  platform: "u-andriy",
} as const

/**
 * Відкриває демо з наперед заданим виглядом (через localStorage до завантаження сторінки).
 * За замовчуванням — під обліковим записом бухгалтера; `user: null` — гість.
 */
export async function openWith(
  page: Page,
  seed: AppearanceSeed,
  path = "/",
  { user = USERS.accountant }: { user?: string | null } = {},
): Promise<void> {
  await openAs(page, path, { user, appearance: seed })
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
}

/** Пароль ще раз перед чутливою дією (`useReauth`): демо-пароль за замовчуванням. */
export async function confirmWithPassword(
  page: Page,
  password = "demo",
): Promise<void> {
  const reauth = page.getByRole("dialog", { name: "Підтвердьте, що це ви" })
  await expect(reauth).toBeVisible()
  await reauth.getByLabel("Пароль", { exact: true }).fill(password)
  await reauth.getByRole("button", { name: "Підтвердити", exact: true }).click()
  await expect(reauth).toBeHidden()
}

/** Меню користувача в топбарі (на сторінці «Теми й вигляд» є ще меню-зразки). */
export const topbarUserMenu = (page: Page) =>
  page
    .locator('[data-slot="topbar"]')
    .getByRole("button", { name: /Меню користувача/ })

/**
 * Клік по пункту щойно відкритого меню топбара. Поки меню з'являється, пункт рухається: після трьох
 * «not stable» Playwright сам прокручує сторінку, меню при липкій шапці підскакує, і клік влучає повз.
 * Тож спершу — кінець анімації меню.
 */
export async function clickMenuItem(item: Locator): Promise<void> {
  await item.evaluate(async (element) => {
    const menu = element.closest("[role=menu]") ?? element
    await Promise.allSettled(menu.getAnimations().map((a) => a.finished))
  })
  await item.click()
}

/** Мова з меню користувача. */
export async function chooseLanguage(page: Page, name: string): Promise<void> {
  await topbarUserMenu(page).click()
  await chooseInSubmenu(page, /Мова/, name)
}

/** Записи змін полів у стрічці запису (ADR-0054). */
export const timelineChanges = (scope: Page | Locator) =>
  scope.locator('[data-slot="timeline-entry"][data-kind="change"]')

/** Сценарій моків для всіх ресурсів через панель розробника. */
export async function chooseScenario(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: /^Моки:/ }).click()
  const panel = page.getByRole("dialog", { name: "Панель розробника" })
  await panel.getByRole("combobox", { name: "Усі ресурси" }).click()
  await page.getByRole("option", { name }).click()
  await panel.getByRole("button", { name: "Закрити" }).click()
  await expect(panel).toBeHidden()
}

/** Ореол поля з помилкою без фокуса (кільце 3 px) і кільце фокуса `--ring` (2 px) у `box-shadow`. */
export const INVALID_HALO = "0px 0px 0px 3px"
export const focusRingOf = (ringColor: string) => `${ringColor} 0px 0px 0px 2px`

/** Обчислені колір рамки й тінь (кільце) елемента, що малює рамку поля. */
export const frameLook = (frame: Locator) =>
  frame.evaluate((element) => {
    const style = getComputedStyle(element)
    return { border: style.borderTopColor, ring: style.boxShadow }
  })

/** Колір токена теми в тому записі, що й у `getComputedStyle` (пробний елемент, а не текст змінної). */
export const themeColor = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.createElement("span")
    probe.style.color = `var(${name})`
    document.body.append(probe)
    const color = getComputedStyle(probe).color
    probe.remove()
    return color
  }, token)
