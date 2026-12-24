/**
 * Вхід, профіль і права (ADR-0003, ADR-0010, PF01): httpOnly cookie-сесія, коди підтвердження,
 * вхід без пароля, ключі доступу, SSO, відновлення пароля, запрошення й реєстрація.
 *
 * Контракт (усе — під `/api/v1`):
 * - `GET /auth/methods` → що ввімкнено в проекті: пароль, вхід без пароля, SSO-провайдери, реєстрація…
 * - `POST /auth/login` { email, password } → `{ status: "authenticated" }` або
 *   `{ status: "challenge", challenge }` — сервер просить підтвердження (другий фактор).
 * - `POST /auth/start` { method: "email" | "sms", identifier } → challenge: код (і посилання) надіслано.
 * - `POST /auth/challenge/send` { method } → challenge: інший метод або повторне надсилання.
 * - `POST /auth/challenge/verify` { method, code, trustDevice } → результат входу;
 *   хибний код — 422 `fieldErrors.code`, забагато спроб — 429.
 * - `POST /auth/link` { token } — посилання з листа; `POST /auth/passkey/options` → `{ publicKey }`,
 *   `POST /auth/passkey/verify` { credential } — ключ доступу (і без пароля, і другим фактором).
 * - SSO: браузер переходить на `GET /auth/sso/<провайдер>/start?returnTo=…`; після провайдера сервер
 *   ставить cookie й повертає на `returnTo` (маршрут застосунку `/auth/callback`).
 * - `POST /auth/password/forgot` { email } → 204 завжди (не розкриваємо, чи є такий акаунт);
 *   `POST /auth/password/reset` { token, password } → результат входу.
 * - `POST /auth/invite/check` { token } → запрошення (`lib/invite-check`); `POST /auth/invite/accept`.
 *   Обидва — 410, коли термін минув або той, хто запросив, уже не може дати ці ролі (ADR-0035);
 *   адреса з обліковим записом приймає запрошення входом (ADR-0040, `lib/invitations`).
 * - `POST /auth/signup` { name, email, password, company } → challenge (підтвердити email).
 * - `{ status: "password_change_required" }` — тимчасовий чи скинутий пароль: спершу новий,
 *   `POST /auth/password/change-required` { password } → результат входу.
 * - `POST /auth/reauth` { password } або { method, code } → { grantedUntil }: повторне підтвердження
 *   перед чутливими діями; без нього вони відповідають 403 `reauth_required`.
 * - `POST /me/email` { email } → challenge (код на нову адресу); `POST /me/email/verify` { code }.
 * - `POST /me/export` → дані надходять листом; `DELETE /me` — видалити акаунт.
 * - `POST /auth/session/extend` → { expiresAt }; `POST /auth/logout` → 204.
 * - `GET /me` → профіль, ролі, ефективні права, компанії, увімкнені фактори; без сесії — 401.
 * - `POST /me/password` { currentPassword, newPassword } → 204.
 * - Після кількох невдалих спроб сервер відповідає 428 `captcha_required`; запит повторюється з
 *   `captchaToken` (Turnstile, ADR-0010).
 * - `GET /auth/methods` → `branding`: логотип, назва, палітра й бічна панель сторінки входу —
 *   сервер обирає за доменом (white-label, ADR-0011).
 * - «Увійти як…» (ADR-0011): `POST /auth/impersonation` { userId, reason } → 204, право
 *   `users:impersonate` і повторне підтвердження; `DELETE /auth/impersonation` → назад до свого
 *   акаунта. Поки триває, `GET /me` містить `impersonator`.
 * - Фактори, сесії, пристрої й журнал входів — `provider.account` (lib/account).
 * - Політика безпеки організації (ADR-0012, lib/security-policy, `provider.admin`):
 *   - обов'язковий другий крок без налаштованого фактора → `{ status: "factor_setup_required",
 *     factors }`: користувач налаштовує фактор (ті самі `/me/factors/*`, без повторного
 *     підтвердження) і завершує `POST /auth/factor-setup/complete` → результат входу;
 *   - пароль, термін дії якого минув, → `password_change_required` з `reason: "expired"`;
 *   - адреса поза дозволеним списком → 403 `ip_not_allowed`.
 * - Немає доступу до жодного фактора: `POST /auth/recovery-request` { comment } на кроці коду → 202;
 *   адміністратор скидає другий крок (`provider.admin.resetFactors`).
 *
 * Права — рядки `<ресурс>:<дія>` ("invoices:approve"), `*` — будь-що. Перевірка на клієнті лише
 * ховає й вимикає дії; сервер (і MSW-моки) перевіряють ті самі права самі.
 */
import type { AuthProvider } from "@/registry/lib/ra-core"

import { ApiError, isApiError, type ApiClient } from "@/registry/lib/api"
import {
  AUTH_ENDPOINTS,
  authMethodsSchema,
  brandingSchema,
  challengeSchema,
  challengeVerifyRequestSchema,
  companyRefSchema,
  inviteAcceptRequestSchema,
  loginRequestSchema,
  loginResultSchema,
  loginStartRequestSchema,
  meSchema,
  PASSWORD_CHANGE_REASONS,
  PASSWORDLESS_METHODS,
  reauthRequestSchema,
  signUpRequestSchema,
  ssoProviderSchema,
  type AuthMethods,
  type Branding,
  type Challenge,
  type LoginResult,
  type Me,
  type PasswordChangeReason,
  type PasswordlessMethod,
  type SignUpRequest,
  type SsoProvider,
} from "@/registry/lib/auth-core"
import {
  AUTH_FACTORS,
  type AuthFactor,
  type SETUP_FACTORS,
} from "@/registry/lib/auth-factors"
import {
  getCompanyId,
  setCompanyId,
  syncCompany,
} from "@/registry/lib/company-scope"
import {
  callEndpoint,
  endpointPath,
  type Endpoint,
  type EndpointBody,
} from "@/registry/lib/endpoints"
import {
  inviteChecker,
  inviteSchema,
  type Invite,
  type InviteAccount,
} from "@/registry/lib/invite-check"
import {
  localizedText,
  localizedTextSchema,
  type LocalizedText,
} from "@/registry/lib/localized-text"
import { getPasskeyAssertion } from "@/registry/lib/passkey"
import {
  createPlatformApis,
  type PlatformApis,
} from "@/registry/lib/platform-api"
import { kitAction, recordDenial } from "@/registry/lib/record-access"
import { grants } from "@/registry/lib/roles"
import { broadcastAuthEvent, setSessionExpiresAt } from "@/registry/lib/session"

/* --------------------------------- Схеми --------------------------------- */

// Сумісність: імена жили тут до ADR-0092; новий код бере їх з lib/auth-factors.
export { AUTH_FACTORS }
export type { AuthFactor }

// Сумісність: імена жили тут до ADR-0092; новий код бере їх з lib/localized-text.
export { localizedText, localizedTextSchema }
export type { LocalizedText }

// Схеми й перелік адрес без ra-core — у `lib/auth-core` (ADR-0093, ADR-0109); проект бере їх і звідси, як раніше.
export {
  AUTH_ENDPOINTS,
  authMethodsSchema,
  brandingSchema,
  challengeSchema,
  challengeVerifyRequestSchema,
  companyRefSchema,
  inviteAcceptRequestSchema,
  loginRequestSchema,
  loginResultSchema,
  loginStartRequestSchema,
  meSchema,
  PASSWORD_CHANGE_REASONS,
  PASSWORDLESS_METHODS,
  reauthRequestSchema,
  signUpRequestSchema,
  ssoProviderSchema,
}
export type {
  AuthMethods,
  Branding,
  Challenge,
  LoginResult,
  Me,
  PasswordChangeReason,
  PasswordlessMethod,
  SignUpRequest,
  SsoProvider,
}

/** Запис кроку входу: відповідь — результат входу, далі профіль або виклик підтвердження. */
type SignInStep = Endpoint & { readonly response: typeof loginResultSchema }

/* ---------------------------------- Права ---------------------------------- */

/** Ключ кешу профілю в TanStack Query (hooks/use-me); `onMe` провайдера оновлює його. */
export const ME_QUERY_KEY = ["erp-ui", "me"] as const

/** Скільки чекати на `POST /auth/logout`, перш ніж вважати вихід невдалим. */
const LOGOUT_TIMEOUT_MS = 10_000

// Перекладач назв дій живе в lib/record-access (ADR-0037); старі імпорти з цього файлу працюють.
export { inviteSchema, kitAction }
export type { Invite, InviteAccount }

/**
 * Чи дозволяє набір прав дію: точний збіг, `<ресурс>:*`, `*` або дія лише над своїми записами
 * (`<ресурс>:<дія>:own`, `grants` з lib/roles). Дії ra-core (`list`, `show`, `edit`) зводяться до
 * `read` і `update`. «Свої» — право ролі: що з конкретним записом, каже позначка сервера
 * `deniedActions` (ADR-0037).
 */
export function hasPermission(
  permissions: readonly string[],
  resource: string,
  action: string,
): boolean {
  return grants(permissions, resource, kitAction(action))
}

/* --------------------------------- Помилки --------------------------------- */

/** Сервер просить підтвердити вхід: показати форму коду з `challenge`. */
export class AuthChallengeError extends ApiError {
  readonly challenge: Challenge

  constructor(challenge: Challenge) {
    super(401, {
      code: "challenge_required",
      message: "Sign-in confirmation required",
    })
    this.name = "AuthChallengeError"
    this.challenge = challenge
  }
}

export function isChallengeRequired(
  error: unknown,
): error is AuthChallengeError {
  return error instanceof AuthChallengeError
}

/** Пароль тимчасовий, протермінований чи не за політикою: спершу встановити новий. */
export class PasswordChangeRequiredError extends ApiError {
  readonly reason: PasswordChangeReason

  constructor(reason: PasswordChangeReason = "temporary") {
    super(401, {
      code: "password_change_required",
      message: "Set a new password to continue",
    })
    this.name = "PasswordChangeRequiredError"
    this.reason = reason
  }
}

/** Політика вимагає другий крок, а його ще немає: налаштувати, потім `completeFactorSetup`. */
export class FactorSetupRequiredError extends ApiError {
  readonly factors: (typeof SETUP_FACTORS)[number][]

  constructor(factors: (typeof SETUP_FACTORS)[number][]) {
    super(401, {
      code: "factor_setup_required",
      message: "Set up two-step verification to continue",
    })
    this.name = "FactorSetupRequiredError"
    this.factors = factors
  }
}

export function isFactorSetupRequired(
  error: unknown,
): error is FactorSetupRequiredError {
  return error instanceof FactorSetupRequiredError
}

export function isPasswordChangeRequired(
  error: unknown,
): error is PasswordChangeRequiredError {
  return error instanceof PasswordChangeRequiredError
}

/** Чутлива дія потребує повторного підтвердження (ReauthDialog), після нього — повторити. */
export function isReauthRequired(error: unknown): boolean {
  return isApiError(error) && error.code === "reauth_required"
}

/** Дія недоступна, поки адміністратор працює від імені користувача. */
export function isImpersonationForbidden(error: unknown): boolean {
  return (
    isApiError(error) &&
    error.status === 403 &&
    error.code === "impersonation_forbidden"
  )
}

/** Після кількох невдалих спроб сервер просить перевірку «не бот». */
export function isCaptchaRequired(error: unknown): boolean {
  return isApiError(error) && error.code === "captcha_required"
}

/* -------------------------------- Провайдер -------------------------------- */

export type LoginParams =
  | { email: string; password: string; captchaToken?: string }
  | { method: "email" | "sms"; identifier: string; captchaToken?: string }
  | {
      method: Exclude<AuthFactor, "passkey">
      code: string
      trustDevice?: boolean
    }
  | { method: "passkey"; trustDevice?: boolean }
  | { link: string }

/**
 * Провайдер входу для ra-core. Поля API платформи (`account`, `audit`, `roles`, `timeline`…) — з
 * `PlatformApis` (lib/platform-api, ADR-0092): тип і доступ `authProvider.audit` ті самі.
 */
export interface ErpAuthProvider extends AuthProvider, PlatformApis {
  /** Профіль поточного користувача (кешується до виходу чи нового входу). */
  getMe: () => Promise<Me>
  /** Завантажити профіль заново (вхід в іншій вкладці, зміна даних). */
  refreshMe: () => Promise<Me>
  /** Що ввімкнено в проекті: від цього залежить сторінка входу. */
  getMethods: () => Promise<AuthMethods>
  login: (params: LoginParams) => Promise<void>
  /** Інший метод підтвердження або повторне надсилання коду. */
  sendCode: (method: AuthFactor) => Promise<Challenge>
  /** Адреса, на яку браузер переходить для входу через провайдера. */
  ssoUrl: (providerId: string, returnTo: string) => string
  forgotPassword: (email: string, captchaToken?: string) => Promise<void>
  resetPassword: (token: string, password: string) => Promise<void>
  getInvite: (token: string) => Promise<Invite>
  acceptInvite: (
    token: string,
    data: { name: string; password: string },
  ) => Promise<void>
  /** Прийняти запрошення обліковим записом, що вже увійшов (ADR-0040). */
  joinInvite: (token: string) => Promise<void>
  signUp: (data: SignUpRequest) => Promise<void>
  changePassword: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<void>
  /** Продовжити сесію («Продовжити роботу» в попередженні). */
  extendSession: () => Promise<void>
  /** Новий пароль замість тимчасового (після `password_change_required`). */
  setNewPassword: (password: string) => Promise<void>
  /** Повторне підтвердження перед чутливою дією; повертає, до коли діє дозвіл (ISO). */
  reauthenticate: (
    params: { password: string } | { method: AuthFactor; code: string },
  ) => Promise<string>
  /** Змінити email: код надходить на нову адресу. */
  changeEmail: (email: string) => Promise<Challenge>
  confirmEmail: (code: string) => Promise<void>
  /** Експорт персональних даних (GDPR): архів надходить листом. */
  exportData: () => Promise<void>
  /** Видалити акаунт (після повторного підтвердження) і вийти. */
  deleteAccount: () => Promise<void>
  /** «Увійти як…»: адміністратор працює від імені користувача; причина — в аудит. */
  impersonate: (userId: string, reason: string) => Promise<void>
  /** Повернутися до свого акаунта. */
  stopImpersonation: () => Promise<void>
  /** Обов'язковий другий крок налаштовано — завершити вхід. */
  completeFactorSetup: () => Promise<void>
  /** Немає доступу до жодного фактора: попросити адміністратора відновити (на кроці коду). */
  requestRecovery: (comment: string) => Promise<void>
}

export interface AuthProviderOptions {
  /** Зміна профілю: вхід, вихід, перезавантаження. */
  onMe?: (me: Me | null) => void
  /** Адреса API для переходів браузера (SSO); за замовчуванням — `/api/v1`. */
  baseUrl?: string
  /** Перевизначити адресу SSO (напр. демо-сторінка провайдера). */
  ssoUrl?: (providerId: string, returnTo: string) => string
}

/** Умовне походження для перевірки шляху: справжня адреса застосунку тут не потрібна. */
const REDIRECT_CHECK_ORIGIN = "http://erp-ui.invalid"

/**
 * Адреса для переходу з параметра (`next`): лише шлях цього застосунку. `https://…`, `//хост` чи
 * `/\хост` вели б на чужий сайт (відкритий редирект). Повертаємо розібране парсером, як прочитає
 * браузер (`/\t/хост` → `//хост`), і без `//` на початку (`/.//хост` після розбору — `//хост`).
 */
export function safeRedirectPath(
  value: string | null | undefined,
  fallback = "/",
): string {
  if (!value?.startsWith("/")) return fallback
  try {
    const url = new URL(value, REDIRECT_CHECK_ORIGIN)
    const path = `${url.pathname}${url.search}${url.hash}`
    return url.origin === REDIRECT_CHECK_ORIGIN && !path.startsWith("//")
      ? path
      : fallback
  } catch {
    return fallback
  }
}

/** Параметр з адреси, зокрема з хеша (`#/auth/callback?next=…`). */
export function urlParam(name: string): string | null {
  if (typeof window === "undefined") return null
  const { search, hash } = window.location
  const fromHash = hash.includes("?") ? hash.slice(hash.indexOf("?")) : ""
  return (
    new URLSearchParams(fromHash).get(name) ??
    new URLSearchParams(search).get(name)
  )
}

export function createAuthProvider(
  client: ApiClient,
  { onMe, baseUrl = "/api/v1", ssoUrl }: AuthProviderOptions = {},
): ErpAuthProvider {
  let me: Promise<Me> | null = null
  /** Сесії вже немає (401 чи вихід): наступний вихід не надсилає `POST /auth/logout`. */
  let sessionEnded = false

  const fetchMe = () => callEndpoint(client, AUTH_ENDPOINTS.me)

  const loadMe = (): Promise<Me> => {
    if (me) return me
    const sentCompany = getCompanyId()
    const request: Promise<Me> = fetchMe()
      .catch((error: unknown) => {
        // Збережену компанію закрили (чи на ПК увійшов інший): 403 навіть на профіль — без неї
        // профіль дасть типову. Лише останній запит і та сама компанія: новіший вибір не стираємо.
        if (
          me !== request ||
          !sentCompany ||
          getCompanyId() !== sentCompany ||
          !isApiError(error) ||
          error.status !== 403
        )
          throw error
        setCompanyId(null)
        return fetchMe()
      })
      .then(
        (profile) => {
          // Поки летів запит, профіль уже запитали заново (швидке перемикання компаній): старіша
          // відповідь не перезаписує новішу.
          if (me !== request) return profile
          sessionEnded = false
          if (profile.sessionExpiresAt)
            setSessionExpiresAt(profile.sessionExpiresAt)
          // Компанія — до перших запитів даних, щоб вони вже йшли з правильним X-Company-Id.
          syncCompany(profile)
          onMe?.(profile)
          return profile
        },
        (error: unknown) => {
          if (me === request) me = null
          throw error
        },
      )
    me = request
    return request
  }

  /** Результат кроку входу: профіль або виклик підтвердження. */
  const finish = async (result: LoginResult) => {
    if (result.status === "challenge")
      throw new AuthChallengeError(result.challenge)
    if (result.status === "password_change_required")
      throw new PasswordChangeRequiredError(result.reason)
    if (result.status === "factor_setup_required")
      throw new FactorSetupRequiredError(result.factors)
    if (result.companyId) setCompanyId(result.companyId)
    me = null
    await loadMe()
    broadcastAuthEvent({ type: "login" })
  }

  // Тип тіла звіряє підпис `step`; сам виклик іде записом загального типу, бо крок приходить параметром.
  const step = <E extends SignInStep>(endpoint: E, body?: EndpointBody<E>) =>
    callEndpoint<SignInStep>(client, endpoint, { body }).then(finish)

  /** Сесія перемкнулася на іншого користувача: профіль заново, інші вкладки — теж. */
  const switched = async () => {
    me = null
    await loadMe()
    broadcastAuthEvent({ type: "login" })
  }

  const loginWithPasskey = async (trustDevice?: boolean) => {
    const { publicKey } = await callEndpoint(
      client,
      AUTH_ENDPOINTS.passkeyOptions,
    )
    const credential = await getPasskeyAssertion(publicKey)
    await step(AUTH_ENDPOINTS.passkeyVerify, { credential, trustDevice })
  }

  return {
    getMe: loadMe,

    refreshMe: () => {
      me = null
      return loadMe()
    },

    getMethods: () => callEndpoint(client, AUTH_ENDPOINTS.methods),

    login(params: LoginParams) {
      if ("link" in params)
        return step(AUTH_ENDPOINTS.link, { token: params.link })
      if ("password" in params) return step(AUTH_ENDPOINTS.login, params)
      if (params.method === "passkey")
        return loginWithPasskey(params.trustDevice)
      if ("code" in params) return step(AUTH_ENDPOINTS.challengeVerify, params)
      return step(AUTH_ENDPOINTS.start, params)
    },

    sendCode: (method) =>
      callEndpoint(client, AUTH_ENDPOINTS.challengeSend, { body: { method } }),

    ssoUrl:
      ssoUrl ??
      ((providerId, returnTo) =>
        `${baseUrl}${endpointPath(AUTH_ENDPOINTS.ssoStart, { provider: providerId })}?returnTo=${encodeURIComponent(returnTo)}`),

    async forgotPassword(email, captchaToken) {
      await callEndpoint(client, AUTH_ENDPOINTS.passwordForgot, {
        body: { email, captchaToken },
      })
    },

    resetPassword: (token, password) =>
      step(AUTH_ENDPOINTS.passwordReset, { token, password }),

    getInvite: inviteChecker(client, inviteSchema),

    acceptInvite: (token, data) =>
      step(AUTH_ENDPOINTS.inviteAccept, { token, ...data }),

    joinInvite: (token) => step(AUTH_ENDPOINTS.inviteAccept, { token }),

    signUp: (data) => step(AUTH_ENDPOINTS.signUp, data),

    async changePassword(currentPassword, newPassword) {
      await callEndpoint(client, AUTH_ENDPOINTS.changePassword, {
        body: { currentPassword, newPassword },
      })
    },

    async extendSession() {
      const { expiresAt } = await callEndpoint(
        client,
        AUTH_ENDPOINTS.sessionExtend,
      )
      setSessionExpiresAt(expiresAt)
    },

    setNewPassword: (password) =>
      step(AUTH_ENDPOINTS.passwordChangeRequired, { password }),

    async reauthenticate(params) {
      const { grantedUntil } = await callEndpoint(
        client,
        AUTH_ENDPOINTS.reauth,
        { body: params },
      )
      return grantedUntil
    },

    changeEmail: (email) =>
      callEndpoint(client, AUTH_ENDPOINTS.changeEmail, { body: { email } }),

    async confirmEmail(code) {
      await callEndpoint(client, AUTH_ENDPOINTS.confirmEmail, {
        body: { code },
      })
      me = null
      await loadMe()
    },

    async exportData() {
      await callEndpoint(client, AUTH_ENDPOINTS.exportData)
    },

    async deleteAccount() {
      await callEndpoint(client, AUTH_ENDPOINTS.deleteAccount)
      me = null
      onMe?.(null)
      setSessionExpiresAt(null)
      broadcastAuthEvent({ type: "logout" })
    },

    async impersonate(userId, reason) {
      await callEndpoint(client, AUTH_ENDPOINTS.impersonate, {
        body: { userId, reason },
      })
      await switched()
    },

    async stopImpersonation() {
      await callEndpoint(client, AUTH_ENDPOINTS.stopImpersonation)
      await switched()
    },

    ...createPlatformApis(client, {
      onMeChange: () => {
        // На кроці налаштування другого кроку профілю ще немає — оновлювати нічого.
        if (!me) return Promise.resolve()
        me = null
        return loadMe()
      },
    }),

    completeFactorSetup: () => step(AUTH_ENDPOINTS.factorSetupComplete),

    async requestRecovery(comment) {
      await callEndpoint(client, AUTH_ENDPOINTS.recoveryRequest, {
        body: { comment },
      })
    },

    /**
     * `{ remote: true }` — сесії на сервері вже немає (вихід в іншій вкладці, 401): лише очистити
     * стан тут. Інакше спершу `POST /auth/logout`; збій (офлайн, 5xx) кидається: сесія на сервері
     * жива, і людина не повинна думати, що вийшла (чужий ПК) — інтерфейс покаже помилку.
     */
    async logout(params?: { remote?: boolean }) {
      // Після 401 (checkAuth, checkError) ra-core виходить сам і помилку не ловить: запит виходу
      // зайвий, а без мережі він зупинив би перехід на сторінку входу.
      if (!params?.remote && !sessionEnded) {
        try {
          // Мережа, що зависла, теж має закінчитись помилкою: автовихід тоді ховає дані сам.
          await callEndpoint(client, AUTH_ENDPOINTS.logout, {
            signal: AbortSignal.timeout(LOGOUT_TIMEOUT_MS),
          })
        } catch (error) {
          // Для інтерфейсу тайм-аут — той самий збій мережі.
          if (error instanceof DOMException && error.name === "TimeoutError")
            throw new ApiError(0, { code: "offline", message: "Timeout" })
          // 401 — сесія вже закінчилась: вихід однаково успішний.
          if (!isApiError(error) || error.status !== 401) throw error
        }
      }
      if (!params?.remote) broadcastAuthEvent({ type: "logout" })
      // Сесії вже немає: повторний вихід (ra-core і SessionGuard на той самий 401) — без запиту.
      sessionEnded = true
      me = null
      onMe?.(null)
      setSessionExpiresAt(null)
    },

    async checkAuth() {
      try {
        await loadMe()
      } catch (error) {
        // 401 — кінець сесії, 403 на профіль — входу немає (блокування, IP поза списком): ra-core
        // виходить в усіх вкладках. Збій сервера чи мережі — не привід виходити: стан помилки.
        const status = isApiError(error) ? error.status : null
        if (status === 401 || status === 403) {
          sessionEnded = true
          throw error
        }
      }
    },

    checkError(error: unknown) {
      // 403 — це «немає прав» на конкретну дію, а не кінець сесії.
      if (isApiError(error) && error.status === 401) {
        me = null
        sessionEnded = true
        return Promise.reject(error)
      }
      return Promise.resolve()
    },

    /** Повернення з SSO (маршрут `/auth/callback`): помилка провайдера або профіль і `next`. */
    async handleCallback() {
      const error = urlParam("error")
      if (error)
        throw new ApiError(401, { code: "unauthenticated", message: error })
      me = null
      await loadMe()
      broadcastAuthEvent({ type: "login" })
      return { redirectTo: safeRedirectPath(urlParam("next")) }
    },

    async getIdentity() {
      const profile = await loadMe()
      return {
        id: profile.id,
        fullName: profile.name,
        avatar: profile.avatarUrl,
      }
    },

    async getPermissions() {
      return (await loadMe()).permissions
    },

    async canAccess({ resource, action, record }) {
      if (recordDenial(record, action)) return false
      return hasPermission((await loadMe()).permissions, resource, action)
    },
  }
}
