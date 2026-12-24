import type { AuthFormFailure } from "@/registry/lib/auth-failure"
import type { SessionItem } from "@/registry/erp/session-list"
import { useDemoTranslation } from "@/i18n"
import { ukLightAccessPage } from "@/i18n/pages"

export const useLightAccessT = () =>
  useDemoTranslation([ukLightAccessPage], { keyPrefix: "lightAccessPage" }).t

/** Демо-сервер проекту: пароль і коди, з якими підтвердження вдається (у проекті — свій сервер, ADR-0119). */
export const DEMO_PASSWORD = "demo-password-12"
export const DEMO_CODE = "123456"
export const LIMIT_CODE = "111111"
export const BLOCKED_CODE = "222222"
export const OFFLINE_CODE = "333333"
export const DEMO_BACKUP_CODE = "ab12-cd34"
const RETRY_AFTER_SECONDS = 30
const SERVER_DELAY_MS = 600

export const TOTP_SETUP = {
  secret: "JBSWY3DPEHPK3PXP",
  uri: "otpauth://totp/Demo:manager?secret=JBSWY3DPEHPK3PXP&issuer=Demo",
}
export const BACKUP_CODES = [
  "ab12cd34",
  "ef56gh78",
  "jk90mn12",
  "pq34rs56",
  "tu78vw90",
  "xy12za34",
]

export const wait = (ms = SERVER_DELAY_MS) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })

/** «Сервер» просить підтвердити дію: так проект упізнає свою відповідь 403. */
export class ReauthNeededError extends Error {}
export const isReauthNeeded = (error: unknown) =>
  error instanceof ReauthNeededError

/** Відповідь «сервера» на код: так проект перетворює статус своєї відповіді на причину відмови. */
export async function checkCode(
  code: string,
): Promise<AuthFormFailure | undefined> {
  await wait()
  if (code === OFFLINE_CODE) throw new TypeError("Failed to fetch")
  if (code === LIMIT_CODE)
    return { kind: "rateLimited", retryAfterSeconds: RETRY_AFTER_SECONDS }
  if (code === BLOCKED_CODE) return { kind: "rateLimited" }
  return code === DEMO_CODE || code === DEMO_BACKUP_CODE
    ? undefined
    : { kind: "codeInvalid" }
}

export async function checkPassword(
  password: string,
): Promise<AuthFormFailure | undefined> {
  await wait()
  return password === DEMO_PASSWORD ? undefined : { kind: "credentials" }
}

const HOUR_MS = 3_600_000
const ago = (hours: number) =>
  new Date(Date.now() - hours * HOUR_MS).toISOString()

/** Сесії «сервера»: ця, телефон і планшет, з якого працює адміністратор. */
export const demoSessions = (): SessionItem[] => [
  {
    id: "s-current",
    current: true,
    device: { type: "desktop", browser: "Chrome", os: "macOS" },
    ip: "203.0.113.10",
    location: "Київ, Україна",
    lastActiveAt: ago(0),
    user: { name: "Олена Коваль", email: "olena@demo.example" },
  },
  {
    id: "s-phone",
    current: false,
    device: { type: "mobile", browser: "Safari", os: "iOS" },
    ip: "203.0.113.24",
    location: "Львів, Україна",
    lastActiveAt: ago(3),
    user: { name: "Олена Коваль", email: "olena@demo.example" },
  },
  {
    id: "s-tablet",
    current: false,
    device: { type: "tablet" },
    lastActiveAt: ago(50),
    impersonatedBy: "Андрій Мельник",
    user: { name: "Іван Петренко", email: "ivan@demo.example" },
  },
]
