/**
 * Акаунт користувача (ADR-0011, ADR-0012, PF01): профіль, способи підтвердження, резервні коди,
 * сесії й пристрої, журнал входів, листи про вхід з нового пристрою, токени API.
 *
 * Контракт (усе — під `/api/v1`, для користувача, що увійшов):
 * - `GET /me/security` → фактори, які можна додати, залишок резервних кодів, чи вимагає компанія
 *   другий крок, листи про новий вхід. `PATCH /me/security` { newSignInAlerts } → 204.
 * - Новий фактор — лише після повторного підтвердження (інакше 403 `reauth_required`):
 *   - застосунок: `POST /me/factors/totp` → { setupId, secret, uri };
 *     `POST /me/factors/totp/verify` { setupId, code } → { factor, backupCodes? };
 *   - SMS/Viber: `POST /me/factors/sms` { phone } → { setupId, destination, resendIn, codeLength };
 *     `POST /me/factors/sms/verify` { setupId, code } → { factor, backupCodes? };
 *   - email: `POST /me/factors/email` → { factor, backupCodes? } (адресу вже підтверджено);
 *   - ключ доступу: `POST /me/factors/passkey/options` → { publicKey } (JSON-форма WebAuthn);
 *     `POST /me/factors/passkey` { name, credential } → { factor, backupCodes? }.
 *   - `backupCodes` приходять разом із першим фактором — їх показують один раз.
 * - `PATCH /me/factors/:id` { name } → фактор; `DELETE /me/factors/:id` → 204. Останній фактор, коли
 *   компанія вимагає другий крок, — 409 `factor_required`.
 * - `POST /me/backup-codes` → { codes }: нові резервні коди, старі більше не діють.
 * - `GET /me/sessions` → сесії; `DELETE /me/sessions/:id` — вийти на пристрої;
 *   `DELETE /me/sessions` — вийти на всіх інших пристроях.
 * - `GET /me/trusted-devices` → пристрої без другого кроку; `DELETE /me/trusted-devices/:id`;
 *   `DELETE /me/trusted-devices` — забути всі.
 * - `GET /me/sign-ins?page=&perPage=` → { data, total }: журнал входів, новіші першими.
 * - Профіль (ADR-0012): `PATCH /me` { name, position, phone, timezone, signature } → 204;
 *   `PUT /me/avatar` (multipart, поле `file`) → { avatarUrl }; `DELETE /me/avatar` → 204.
 * - Токени API (ADR-0012): `GET /me/api-tokens` → { tokens, scopes }; `POST /me/api-tokens`
 *   { name, scopes, expiresInDays } → { token, item } — сам токен показується один раз;
 *   `DELETE /me/api-tokens/:id` — відкликати. Права токена — не ширші за права користувача.
 * - Сповіщення (ADR-0013): `GET` / `PUT /me/notification-settings` — див. lib/notification-settings.
 * - Під час «Увійти як…» (ADR-0011) зміни безпеки недоступні: 403 `impersonation_forbidden`.
 */
import { z } from "zod"

import { listResultSchema, type ApiClient } from "@/registry/lib/api"
import { SETUP_FACTORS, type SetupFactor } from "@/registry/lib/auth-factors"
import { callEndpoint, type EndpointMap } from "@/registry/lib/endpoints"
import {
  notificationSettingsSchema,
  type NotificationSettings,
  type NotificationSettingsUpdate,
} from "@/registry/lib/notification-settings"
import { createPasskey } from "@/registry/lib/passkey"

/* --------------------------------- Схеми --------------------------------- */

// Сумісність: константа жила тут до ADR-0092, тепер — у lib/auth-factors.
export { SETUP_FACTORS }
export type { SetupFactor }

export const DEVICE_TYPES = ["desktop", "mobile", "tablet"] as const

export const deviceSchema = z.object({
  type: z.enum(DEVICE_TYPES),
  /** «Chrome», «Safari»… */
  browser: z.string().optional(),
  /** «Windows», «iOS»… */
  os: z.string().optional(),
})
export type Device = z.infer<typeof deviceSchema>

export const factorSchema = z.object({
  id: z.string(),
  type: z.enum(SETUP_FACTORS),
  /** Назва від користувача: «iPhone», «YubiKey». */
  name: z.string().optional(),
  /** Маскована адреса для sms та email: «+380 •• ••• •• 45». */
  destination: z.string().optional(),
  createdAt: z.string(),
  lastUsedAt: z.string().nullable().optional(),
})
export type Factor = z.infer<typeof factorSchema>

export const securityOverviewSchema = z.object({
  factors: z.array(factorSchema),
  /** Які фактори проект дозволяє додати. */
  available: z.array(z.enum(SETUP_FACTORS)),
  /** Резервні коди: скільки лишилось; null — ще не створено. */
  backupCodes: z
    .object({
      remaining: z.number().int().min(0),
      total: z.number().int().min(1),
    })
    .nullable(),
  /** Компанія вимагає другий крок: останній фактор не видалити. */
  twoFactorRequired: z.boolean(),
  /** Лист про вхід з нового пристрою. */
  newSignInAlerts: z.boolean(),
  /** Коли востаннє змінено пароль (ISO); null — пароля немає (лише SSO чи вхід без пароля). */
  passwordChangedAt: z.string().nullable().optional(),
})
export type SecurityOverview = z.infer<typeof securityOverviewSchema>

export const totpSetupSchema = z.object({
  setupId: z.string(),
  /** Ключ base32 для введення вручну. */
  secret: z.string(),
  /** `otpauth://totp/…` — вміст QR-коду. */
  uri: z.string(),
})
export type TotpSetup = z.infer<typeof totpSetupSchema>

export const smsSetupSchema = z.object({
  setupId: z.string(),
  destination: z.string(),
  resendIn: z.number().int().min(0).optional(),
  codeLength: z.number().int().min(4).max(12).optional(),
})
export type SmsSetup = z.infer<typeof smsSetupSchema>

export const factorEnrolledSchema = z.object({
  factor: factorSchema,
  /** Резервні коди, якщо це перший фактор: показати один раз. */
  backupCodes: z.array(z.string()).optional(),
})
export type FactorEnrolled = z.infer<typeof factorEnrolledSchema>

const backupCodesSchema = z.object({ codes: z.array(z.string()).min(1) })
const passkeyCreationSchema = z.object({
  publicKey: z.custom<PublicKeyCredentialCreationOptionsJSON>(
    (value) => typeof value === "object" && value !== null,
  ),
})

export const accountSessionSchema = z.object({
  id: z.string(),
  /** Сесія цього браузера. */
  current: z.boolean(),
  device: deviceSchema,
  ip: z.string().optional(),
  /** Приблизно за IP: «Київ, Україна». */
  location: z.string().optional(),
  createdAt: z.string(),
  lastActiveAt: z.string(),
  /** Адміністратор, що працює від імені користувача («Увійти як…»). */
  impersonatedBy: z.string().optional(),
})
export type AccountSession = z.infer<typeof accountSessionSchema>

export const trustedDeviceSchema = z.object({
  id: z.string(),
  current: z.boolean(),
  device: deviceSchema,
  location: z.string().optional(),
  createdAt: z.string(),
  expiresAt: z.string(),
})
export type TrustedDevice = z.infer<typeof trustedDeviceSchema>

/** Чим увійшли: пароль, фактор, посилання, SSO або «Увійти як…» адміністратора. */
export const SIGN_IN_METHODS = [
  "password",
  "totp",
  "backup_code",
  "sms",
  "email",
  "passkey",
  "link",
  "sso",
  "impersonation",
] as const
export type SignInMethod = (typeof SIGN_IN_METHODS)[number]

export const signInEventSchema = z.object({
  id: z.string(),
  at: z.string(),
  /** blocked — забагато спроб або перевірка «не бот» не пройдена. */
  result: z.enum(["success", "failed", "blocked"]),
  method: z.enum(SIGN_IN_METHODS),
  /** Назва SSO-провайдера. */
  provider: z.string().optional(),
  device: deviceSchema,
  ip: z.string().optional(),
  location: z.string().optional(),
  /** Перший вхід із цього пристрою — про нього надходить лист. */
  newDevice: z.boolean().optional(),
  impersonatedBy: z.string().optional(),
})
export type SignInEvent = z.infer<typeof signInEventSchema>

const signInPageSchema = listResultSchema(signInEventSchema)
export type SignInPage = z.infer<typeof signInPageSchema>

/** Що користувач змінює у профілі; відсутнє поле — без змін, "" — очистити. */
export const profileUpdateSchema = z.object({
  name: z.string().optional(),
  /** Посада: «Головна бухгалтерка». */
  position: z.string().optional(),
  /** Контактний телефон (E.164); вхід кодом у SMS — окремо, у факторах. */
  phone: z.string().optional(),
  /** Часовий пояс IANA: «Europe/Kyiv». */
  timezone: z.string().optional(),
  /** Підпис для листів і документів. */
  signature: z.string().optional(),
})
export type ProfileUpdate = z.infer<typeof profileUpdateSchema>

const avatarSchema = z.object({ avatarUrl: z.string() })

/** Термін дії токена в днях; null — без терміну. */
export const API_TOKEN_EXPIRY_DAYS = [30, 90, 365, null] as const

export const apiTokenSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Початок токена, щоб відрізнити: «erp_7f3a…». */
  prefix: z.string(),
  scopes: z.array(z.string()),
  createdAt: z.string(),
  expiresAt: z.string().nullable(),
  lastUsedAt: z.string().nullable().optional(),
})
export type ApiToken = z.infer<typeof apiTokenSchema>

export const apiTokenScopeSchema = z.object({
  /** Право `<ресурс>:<дія>`: «invoices:read». */
  id: z.string(),
  /** Підпис мовою з `Accept-Language`: «Перегляд». */
  label: z.string(),
  /** Група (ресурс): «Рахунки». */
  group: z.string(),
})
export type ApiTokenScope = z.infer<typeof apiTokenScopeSchema>

const apiTokensSchema = z.object({
  tokens: z.array(apiTokenSchema),
  /** Права, які можна дати токену (не ширші за права користувача). */
  scopes: z.array(apiTokenScopeSchema),
})
export type ApiTokens = z.infer<typeof apiTokensSchema>

const apiTokenCreatedSchema = z.object({
  /** Повний токен — показати один раз. */
  token: z.string(),
  item: apiTokenSchema,
})
export type ApiTokenCreated = z.infer<typeof apiTokenCreatedSchema>

/** Тіло `POST /me/api-tokens`. */
export const apiTokenInputSchema = z.object({
  name: z.string(),
  scopes: z.array(z.string()),
  /** Термін дії в днях (`API_TOKEN_EXPIRY_DAYS`); null — без терміну. */
  expiresInDays: z.number().nullable(),
})

/** Фактори, резервні коди, сесії, пристрої й журнал входів. */
const SECURITY_NORM = "ADR-0011"
/** Профіль і токени API. */
const PROFILE_NORM = "ADR-0012"
const NOTIFICATIONS_NORM = "ADR-0013"

/** Адреси акаунта (перелік — ADR-0109). */
export const ACCOUNT_ENDPOINTS = {
  security: {
    method: "GET",
    path: "/me/security",
    response: securityOverviewSchema,
    norm: SECURITY_NORM,
  },
  setSignInAlerts: {
    method: "PATCH",
    path: "/me/security",
    request: z.object({ newSignInAlerts: z.boolean() }),
    norm: SECURITY_NORM,
    errors: ["validation", "impersonation_forbidden"],
  },
  startTotp: {
    method: "POST",
    path: "/me/factors/totp",
    response: totpSetupSchema,
    norm: SECURITY_NORM,
    errors: ["forbidden", "reauth_required", "impersonation_forbidden"],
  },
  verifyTotp: {
    method: "POST",
    path: "/me/factors/totp/verify",
    request: z.object({ setupId: z.string(), code: z.string() }),
    response: factorEnrolledSchema,
    norm: SECURITY_NORM,
    errors: [
      "token_expired",
      "validation",
      "reauth_required",
      "impersonation_forbidden",
    ],
  },
  startSms: {
    method: "POST",
    path: "/me/factors/sms",
    request: z.object({ phone: z.string() }),
    response: smsSetupSchema,
    norm: SECURITY_NORM,
    errors: [
      "forbidden",
      "validation",
      "reauth_required",
      "impersonation_forbidden",
    ],
  },
  verifySms: {
    method: "POST",
    path: "/me/factors/sms/verify",
    request: z.object({ setupId: z.string(), code: z.string() }),
    response: factorEnrolledSchema,
    norm: SECURITY_NORM,
    errors: [
      "token_expired",
      "validation",
      "reauth_required",
      "impersonation_forbidden",
    ],
  },
  enableEmail: {
    method: "POST",
    path: "/me/factors/email",
    response: factorEnrolledSchema,
    norm: SECURITY_NORM,
    errors: [
      "forbidden",
      "conflict",
      "reauth_required",
      "impersonation_forbidden",
    ],
  },
  passkeyOptions: {
    method: "POST",
    path: "/me/factors/passkey/options",
    response: passkeyCreationSchema,
    norm: SECURITY_NORM,
    errors: ["forbidden", "reauth_required", "impersonation_forbidden"],
  },
  addPasskey: {
    method: "POST",
    path: "/me/factors/passkey",
    // `credential` — JSON-форма WebAuthn від браузера (`createPasskey`), кіт її не розбирає.
    request: z.object({ name: z.string(), credential: z.unknown() }),
    response: factorEnrolledSchema,
    norm: SECURITY_NORM,
    errors: ["validation", "reauth_required", "impersonation_forbidden"],
  },
  renameFactor: {
    method: "PATCH",
    path: "/me/factors/:id",
    request: z.object({ name: z.string() }),
    response: factorSchema,
    norm: SECURITY_NORM,
    errors: ["not_found", "validation", "impersonation_forbidden"],
  },
  removeFactor: {
    method: "DELETE",
    path: "/me/factors/:id",
    norm: SECURITY_NORM,
    errors: [
      "not_found",
      "factor_required",
      "reauth_required",
      "impersonation_forbidden",
    ],
  },
  regenerateBackupCodes: {
    method: "POST",
    path: "/me/backup-codes",
    response: backupCodesSchema,
    norm: SECURITY_NORM,
    errors: ["factor_required", "reauth_required", "impersonation_forbidden"],
  },
  sessions: {
    method: "GET",
    path: "/me/sessions",
    response: z.array(accountSessionSchema),
    norm: SECURITY_NORM,
  },
  endSession: {
    method: "DELETE",
    path: "/me/sessions/:id",
    norm: SECURITY_NORM,
    errors: ["not_found", "impersonation_forbidden"],
  },
  endOtherSessions: {
    method: "DELETE",
    path: "/me/sessions",
    norm: SECURITY_NORM,
    errors: ["impersonation_forbidden"],
  },
  trustedDevices: {
    method: "GET",
    path: "/me/trusted-devices",
    response: z.array(trustedDeviceSchema),
    norm: SECURITY_NORM,
  },
  forgetDevice: {
    method: "DELETE",
    path: "/me/trusted-devices/:id",
    norm: SECURITY_NORM,
    errors: ["not_found", "impersonation_forbidden"],
  },
  forgetAllDevices: {
    method: "DELETE",
    path: "/me/trusted-devices",
    norm: SECURITY_NORM,
    errors: ["impersonation_forbidden"],
  },
  signIns: {
    method: "GET",
    path: "/me/sign-ins",
    response: signInPageSchema,
    norm: SECURITY_NORM,
  },
  updateProfile: {
    method: "PATCH",
    path: "/me",
    request: profileUpdateSchema,
    norm: PROFILE_NORM,
  },
  uploadAvatar: {
    method: "PUT",
    path: "/me/avatar",
    form: ["file"],
    response: avatarSchema,
    norm: PROFILE_NORM,
  },
  removeAvatar: { method: "DELETE", path: "/me/avatar", norm: PROFILE_NORM },
  apiTokens: {
    method: "GET",
    path: "/me/api-tokens",
    response: apiTokensSchema,
    norm: PROFILE_NORM,
    errors: ["forbidden"],
  },
  createApiToken: {
    method: "POST",
    path: "/me/api-tokens",
    request: apiTokenInputSchema,
    response: apiTokenCreatedSchema,
    norm: PROFILE_NORM,
    errors: [
      "forbidden",
      "validation",
      "reauth_required",
      "impersonation_forbidden",
    ],
  },
  revokeApiToken: {
    method: "DELETE",
    path: "/me/api-tokens/:id",
    norm: PROFILE_NORM,
    errors: ["forbidden", "not_found", "impersonation_forbidden"],
  },
  notificationSettings: {
    method: "GET",
    path: "/me/notification-settings",
    response: notificationSettingsSchema,
    norm: NOTIFICATIONS_NORM,
  },
  updateNotificationSettings: {
    method: "PUT",
    path: "/me/notification-settings",
    request: notificationSettingsSchema.pick({
      settings: true,
      quietHours: true,
    }),
    response: notificationSettingsSchema,
    norm: NOTIFICATIONS_NORM,
  },
} as const satisfies EndpointMap

/* -------------------------------- Клієнт API -------------------------------- */

export interface AccountApi {
  getSecurity: () => Promise<SecurityOverview>
  setSignInAlerts: (enabled: boolean) => Promise<void>
  startTotp: () => Promise<TotpSetup>
  verifyTotp: (setupId: string, code: string) => Promise<FactorEnrolled>
  startSms: (phone: string) => Promise<SmsSetup>
  verifySms: (setupId: string, code: string) => Promise<FactorEnrolled>
  enableEmail: () => Promise<FactorEnrolled>
  /** Системне вікно створення ключа; скасування — `PasskeyCancelledError`. */
  addPasskey: (name: string) => Promise<FactorEnrolled>
  renameFactor: (id: string, name: string) => Promise<Factor>
  removeFactor: (id: string) => Promise<void>
  regenerateBackupCodes: () => Promise<string[]>
  getSessions: () => Promise<AccountSession[]>
  endSession: (id: string) => Promise<void>
  endOtherSessions: () => Promise<void>
  getTrustedDevices: () => Promise<TrustedDevice[]>
  forgetDevice: (id: string) => Promise<void>
  forgetAllDevices: () => Promise<void>
  getSignIns: (page: number, perPage: number) => Promise<SignInPage>
  updateProfile: (patch: ProfileUpdate) => Promise<void>
  /** Квадратне зображення (AvatarEditor обрізає й стискає); повертає нову адресу. */
  uploadAvatar: (image: Blob) => Promise<string>
  removeAvatar: () => Promise<void>
  getApiTokens: () => Promise<ApiTokens>
  createApiToken: (data: {
    name: string
    scopes: string[]
    expiresInDays: number | null
  }) => Promise<ApiTokenCreated>
  revokeApiToken: (id: string) => Promise<void>
  /** Сповіщення: події, канали, тихі години (ADR-0013, lib/notification-settings). */
  getNotificationSettings: () => Promise<NotificationSettings>
  updateNotificationSettings: (
    update: NotificationSettingsUpdate,
  ) => Promise<NotificationSettings>
}

export interface AccountApiOptions {
  /** Профіль змінився (фактори, ім'я, фото): `/me` треба завантажити заново. */
  onMeChange?: () => Promise<unknown>
}

export function createAccountApi(
  client: ApiClient,
  { onMeChange }: AccountApiOptions = {},
): AccountApi {
  /** Після зміни оновити профіль, але повернути результат дії. */
  const changed = async <T>(result: T): Promise<T> => {
    try {
      await onMeChange?.()
    } catch {
      // Дія на сервері вже вдалася (нові резервні коди, фото): збій оновлення профілю не робить
      // її помилкою. Ціна: useMe (staleTime Infinity) показує попередній профіль до наступного
      // перечитування (useRefreshMe, перезавантаження), а 401 тут проявиться в наступному запиті.
    }
    return result
  }

  return {
    getSecurity: () => callEndpoint(client, ACCOUNT_ENDPOINTS.security),

    async setSignInAlerts(enabled) {
      await callEndpoint(client, ACCOUNT_ENDPOINTS.setSignInAlerts, {
        body: { newSignInAlerts: enabled },
      })
    },

    startTotp: () => callEndpoint(client, ACCOUNT_ENDPOINTS.startTotp),

    verifyTotp: (setupId, code) =>
      callEndpoint(client, ACCOUNT_ENDPOINTS.verifyTotp, {
        body: { setupId, code },
      }).then(changed),

    startSms: (phone) =>
      callEndpoint(client, ACCOUNT_ENDPOINTS.startSms, { body: { phone } }),

    verifySms: (setupId, code) =>
      callEndpoint(client, ACCOUNT_ENDPOINTS.verifySms, {
        body: { setupId, code },
      }).then(changed),

    enableEmail: () =>
      callEndpoint(client, ACCOUNT_ENDPOINTS.enableEmail).then(changed),

    async addPasskey(name) {
      const { publicKey } = await callEndpoint(
        client,
        ACCOUNT_ENDPOINTS.passkeyOptions,
      )
      const credential = await createPasskey(publicKey)
      return callEndpoint(client, ACCOUNT_ENDPOINTS.addPasskey, {
        body: { name, credential },
      }).then(changed)
    },

    renameFactor: (factorId, name) =>
      callEndpoint(client, ACCOUNT_ENDPOINTS.renameFactor, {
        params: { id: factorId },
        body: { name },
      }),

    async removeFactor(factorId) {
      await callEndpoint(client, ACCOUNT_ENDPOINTS.removeFactor, {
        params: { id: factorId },
      })
      await changed(undefined)
    },

    async regenerateBackupCodes() {
      const { codes } = await callEndpoint(
        client,
        ACCOUNT_ENDPOINTS.regenerateBackupCodes,
      )
      return changed(codes)
    },

    getSessions: () => callEndpoint(client, ACCOUNT_ENDPOINTS.sessions),

    async endSession(sessionId) {
      await callEndpoint(client, ACCOUNT_ENDPOINTS.endSession, {
        params: { id: sessionId },
      })
    },

    async endOtherSessions() {
      await callEndpoint(client, ACCOUNT_ENDPOINTS.endOtherSessions)
    },

    getTrustedDevices: () =>
      callEndpoint(client, ACCOUNT_ENDPOINTS.trustedDevices),

    async forgetDevice(deviceId) {
      await callEndpoint(client, ACCOUNT_ENDPOINTS.forgetDevice, {
        params: { id: deviceId },
      })
    },

    async forgetAllDevices() {
      await callEndpoint(client, ACCOUNT_ENDPOINTS.forgetAllDevices)
    },

    getSignIns: (page, perPage) =>
      callEndpoint(client, ACCOUNT_ENDPOINTS.signIns, {
        query: { page: String(page), perPage: String(perPage) },
      }),

    async updateProfile(patch) {
      await callEndpoint(client, ACCOUNT_ENDPOINTS.updateProfile, {
        body: patch,
      })
      await changed(undefined)
    },

    async uploadAvatar(image) {
      const form = new FormData()
      form.append("file", image, "avatar")
      const { avatarUrl } = await callEndpoint(
        client,
        ACCOUNT_ENDPOINTS.uploadAvatar,
        { body: form },
      )
      return changed(avatarUrl)
    },

    async removeAvatar() {
      await callEndpoint(client, ACCOUNT_ENDPOINTS.removeAvatar)
      await changed(undefined)
    },

    getApiTokens: () => callEndpoint(client, ACCOUNT_ENDPOINTS.apiTokens),

    createApiToken: (data) =>
      callEndpoint(client, ACCOUNT_ENDPOINTS.createApiToken, { body: data }),

    async revokeApiToken(tokenId) {
      await callEndpoint(client, ACCOUNT_ENDPOINTS.revokeApiToken, {
        params: { id: tokenId },
      })
    },

    getNotificationSettings: () =>
      callEndpoint(client, ACCOUNT_ENDPOINTS.notificationSettings),

    updateNotificationSettings: (update) =>
      callEndpoint(client, ACCOUNT_ENDPOINTS.updateNotificationSettings, {
        body: update,
      }),
  }
}

/* ------------------------------ Ключі кешу ------------------------------ */

/** Ключі TanStack Query для екранів безпеки: інвалідація після змін. */
export const ACCOUNT_QUERY_KEYS = {
  security: ["erp-ui", "account", "security"],
  sessions: ["erp-ui", "account", "sessions"],
  trustedDevices: ["erp-ui", "account", "trusted-devices"],
  signIns: ["erp-ui", "account", "sign-ins"],
  apiTokens: ["erp-ui", "account", "api-tokens"],
  notifications: ["erp-ui", "account", "notifications"],
} as const

/** Опис пристрою з User-Agent — для моків і серверів без власного розбору. */
export function deviceFromUserAgent(userAgent: string): Device {
  const ua = userAgent.toLowerCase()
  const tablet =
    /ipad|tablet/.test(ua) || (/android/.test(ua) && !/mobile/.test(ua))
  const mobile = !tablet && /iphone|android|mobile/.test(ua)
  const os = /iphone|ipad|ios/.test(ua)
    ? "iOS"
    : /android/.test(ua)
      ? "Android"
      : /windows/.test(ua)
        ? "Windows"
        : /mac os|macintosh/.test(ua)
          ? "macOS"
          : /linux/.test(ua)
            ? "Linux"
            : undefined
  const browser = /edg\//.test(ua)
    ? "Edge"
    : /firefox\//.test(ua)
      ? "Firefox"
      : /chrome\/|chromium\//.test(ua)
        ? "Chrome"
        : /safari\//.test(ua)
          ? "Safari"
          : undefined
  return {
    type: tablet ? "tablet" : mobile ? "mobile" : "desktop",
    ...(browser ? { browser } : {}),
    ...(os ? { os } : {}),
  }
}
