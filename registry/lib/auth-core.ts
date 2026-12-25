/**
 * Вхід і профіль без ra-core (ADR-0093): схеми відповідей і тіл запитів та перелік адрес (ADR-0109).
 * Їх бере й сервер на TypeScript. Провайдер, помилки входу й опис контракту — у `lib/auth`, який усе
 * звідси реекспортує: проект бере імена з `lib/auth`, як раніше.
 */
import { z } from "zod"

import { PALETTES } from "@/registry/lib/appearance-core"
import { AUTH_FACTORS, SETUP_FACTORS } from "@/registry/lib/auth-factors"
import type { EndpointMap } from "@/registry/lib/endpoints"
import { localizedTextSchema } from "@/registry/lib/localized-text"

/* --------------------------------- Схеми --------------------------------- */

/** Вхід без пароля: код чи посилання на email, код у SMS/Viber, ключ доступу. */
export const PASSWORDLESS_METHODS = ["email", "sms", "passkey"] as const
export type PasswordlessMethod = (typeof PASSWORDLESS_METHODS)[number]

export const ssoProviderSchema = z.object({
  /** Сегмент шляху `/auth/sso/<id>/start`. */
  id: z.string(),
  /** google і apple мають готові кнопки за правилами брендів; oidc — будь-який провайдер з конфігу. */
  type: z.enum(["google", "apple", "oidc"]),
  /** Назва для кнопки «Увійти через …» (для oidc). */
  name: z.string(),
})
export type SsoProvider = z.infer<typeof ssoProviderSchema>

/** Бренд сторінки входу (white-label): сервер обирає за доменом. */
export const brandingSchema = z.object({
  /** Назва компанії чи продукту: заголовок вкладки й підпис логотипа. */
  name: z.string(),
  logoUrl: z.string().optional(),
  /** Логотип для темної теми; немає — той самий. */
  logoDarkUrl: z.string().optional(),
  /** Палітра бренду — типова для гостя й для користувача без власного вибору. */
  palette: z.enum(PALETTES).optional(),
  /** Бічна панель на широких екранах. */
  panel: z
    .object({
      title: localizedTextSchema,
      text: localizedTextSchema.optional(),
      /** Фонове зображення (декоративне). */
      imageUrl: z.string().optional(),
    })
    .optional(),
  supportEmail: z.string().optional(),
  termsUrl: z.string().optional(),
  privacyUrl: z.string().optional(),
})
export type Branding = z.infer<typeof brandingSchema>

export const authMethodsSchema = z.object({
  password: z.boolean(),
  passwordless: z.array(z.enum(PASSWORDLESS_METHODS)),
  providers: z.array(ssoProviderSchema),
  passwordReset: z.boolean(),
  signUp: z.boolean(),
  /** Скільки днів пристрій може бути довіреним (без другого фактора); 0 — вимкнено. */
  trustedDeviceDays: z.number().int().min(0),
  /** Автовихід після бездіяльності, хв; null — вимкнено. */
  idleTimeoutMinutes: z.number().int().positive().nullable(),
  /** Ключ сайту Turnstile для перевірки «не бот». */
  captchaSiteKey: z.string().optional(),
  branding: brandingSchema.optional(),
  /** Вимоги до пароля з політики організації (ADR-0012); немає — типові кіта. */
  passwordPolicy: z.object({ minLength: z.number().int().min(1) }).optional(),
})
export type AuthMethods = z.infer<typeof authMethodsSchema>

export const challengeSchema = z.object({
  /** Методи, якими можна підтвердити цей вхід. */
  methods: z.array(z.enum(AUTH_FACTORS)).min(1),
  /** Поточний метод: для sms/email код уже надіслано. */
  method: z.enum(AUTH_FACTORS),
  /** Куди надіслано код, у маскованому вигляді: «+380 •• ••• 45», «o•••@zoriana.example». */
  destination: z.string().optional(),
  /** Через скільки секунд можна надіслати код знову. */
  resendIn: z.number().int().min(0).optional(),
  /** Довжина коду (за замовчуванням 6; резервні коди — свої). */
  codeLength: z.number().int().min(4).max(12).optional(),
  /** true — другий крок після пароля; false — вхід без пароля. */
  secondFactor: z.boolean(),
})
export type Challenge = z.infer<typeof challengeSchema>

/** Чому треба новий пароль: тимчасовий, минув термін, не відповідає політиці. */
export const PASSWORD_CHANGE_REASONS = [
  "temporary",
  "expired",
  "policy",
] as const
export type PasswordChangeReason = (typeof PASSWORD_CHANGE_REASONS)[number]

export const loginResultSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("authenticated"),
    /** Компанія, до якої людину щойно додали (запрошення, ADR-0040): стає поточною. */
    companyId: z.string().nullish(),
  }),
  z.object({ status: z.literal("challenge"), challenge: challengeSchema }),
  z.object({
    status: z.literal("password_change_required"),
    reason: z.enum(PASSWORD_CHANGE_REASONS).optional(),
  }),
  z.object({
    status: z.literal("factor_setup_required"),
    /** Які фактори політика дозволяє налаштувати. */
    factors: z.array(z.enum(SETUP_FACTORS)).min(1),
  }),
])
export type LoginResult = z.infer<typeof loginResultSchema>

export const companyRefSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
})

export const meSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  phone: z.string().optional(),
  avatarUrl: z.string().optional(),
  roles: z.array(z.string()),
  /** Ефективні права з усіх ролей: "invoices:read", "invoices:*", "*". */
  permissions: z.array(z.string()),
  companies: z.array(companyRefSchema),
  /** Компанія за замовчуванням для `X-Company-Id`. */
  companyId: z.string().nullable(),
  /** Увімкнені другі фактори; порожньо — другого кроку немає. */
  factors: z.array(z.enum(AUTH_FACTORS)),
  /** Коли сесія закінчиться без активності (ISO). */
  sessionExpiresAt: z.string().optional(),
  /** Адміністратор, що працює від імені цього користувача («Увійти як…»). */
  impersonator: z.object({ id: z.string(), name: z.string() }).optional(),
  /** Профіль (ADR-0012): посада, часовий пояс IANA, підпис для листів. */
  position: z.string().optional(),
  timezone: z.string().optional(),
  signature: z.string().optional(),
})
export type Me = z.infer<typeof meSchema>

export const signUpRequestSchema = z.object({
  name: z.string().min(1),
  email: z.email(),
  password: z.string().min(1),
  company: z.object({
    name: z.string().min(1),
    /** ЄДРПОУ або РНОКПП (LC12), необов'язково. */
    code: z.string().optional(),
  }),
  captchaToken: z.string().optional(),
})
export type SignUpRequest = z.infer<typeof signUpRequestSchema>

const expiresSchema = z.object({ expiresAt: z.string() })
const reauthSchema = z.object({ grantedUntil: z.string() })
const passkeyOptionsSchema = z.object({
  publicKey: z.custom<PublicKeyCredentialRequestOptionsJSON>(
    (value) => typeof value === "object" && value !== null,
  ),
})

/** Тіло `POST /auth/login`. */
export const loginRequestSchema = z.object({
  email: z.string(),
  password: z.string(),
  captchaToken: z.string().optional(),
})

/** Тіло `POST /auth/start`: вхід без пароля кодом на email чи телефон. */
export const loginStartRequestSchema = z.object({
  method: z.enum(["email", "sms"]),
  identifier: z.string(),
  captchaToken: z.string().optional(),
})

/** Тіло `POST /auth/challenge/verify`; ключ доступу підтверджує `POST /auth/passkey/verify`. */
export const challengeVerifyRequestSchema = z.object({
  method: z.enum(AUTH_FACTORS).exclude(["passkey"]),
  code: z.string(),
  trustDevice: z.boolean().optional(),
})

/** Тіло `POST /auth/invite/accept`: без імені й пароля — обліковим записом, що вже є (ADR-0040). */
export const inviteAcceptRequestSchema = z.object({
  token: z.string(),
  name: z.string().optional(),
  password: z.string().optional(),
})

/** Тіло `POST /auth/reauth`: пароль або код одного з методів. */
export const reauthRequestSchema = z.union([
  z.object({ password: z.string() }),
  z.object({ method: z.enum(AUTH_FACTORS), code: z.string() }),
])

/* --------------------------------- Адреси --------------------------------- */

const AUTH_MODEL_NORM = "ADR-0003"
const SIGN_IN_NORM = "ADR-0010"
const IMPERSONATION_NORM = "ADR-0011"
const SECURITY_POLICY_NORM = "ADR-0012"

/** Адреси входу й профілю (перелік — ADR-0109); `access` — хто звертається без повної сесії (ADR-0126). */
export const AUTH_ENDPOINTS = {
  me: {
    method: "GET",
    path: "/me",
    response: meSchema,
    norm: AUTH_MODEL_NORM,
    errors: ["forbidden"],
  },
  methods: {
    method: "GET",
    path: "/auth/methods",
    response: authMethodsSchema,
    norm: SIGN_IN_NORM,
    access: "guest",
  },
  login: {
    method: "POST",
    path: "/auth/login",
    request: loginRequestSchema,
    response: loginResultSchema,
    norm: AUTH_MODEL_NORM,
    access: "guest",
    errors: [
      "unauthenticated",
      "account_blocked",
      "ip_not_allowed",
      "captcha_required",
    ],
  },
  start: {
    method: "POST",
    path: "/auth/start",
    request: loginStartRequestSchema,
    response: loginResultSchema,
    norm: SIGN_IN_NORM,
    access: "guest",
  },
  challengeSend: {
    method: "POST",
    path: "/auth/challenge/send",
    request: z.object({ method: z.enum(AUTH_FACTORS) }),
    response: challengeSchema,
    norm: SIGN_IN_NORM,
    access: "signing-in",
  },
  challengeVerify: {
    method: "POST",
    path: "/auth/challenge/verify",
    request: challengeVerifyRequestSchema,
    response: loginResultSchema,
    norm: SIGN_IN_NORM,
    access: "signing-in",
  },
  link: {
    method: "POST",
    path: "/auth/link",
    request: z.object({ token: z.string() }),
    response: loginResultSchema,
    norm: SIGN_IN_NORM,
    access: "guest",
  },
  passkeyOptions: {
    method: "POST",
    path: "/auth/passkey/options",
    response: passkeyOptionsSchema,
    norm: SIGN_IN_NORM,
    access: "guest",
  },
  passkeyVerify: {
    method: "POST",
    path: "/auth/passkey/verify",
    // `credential` — JSON-форма WebAuthn (`PublicKeyCredential.toJSON()`).
    request: z.object({
      credential: z.unknown(),
      trustDevice: z.boolean().optional(),
    }),
    response: loginResultSchema,
    norm: SIGN_IN_NORM,
    access: "guest",
  },
  /** Перехід браузера, а не запит клієнта: адресу збирає `ssoUrl`, додаючи `?returnTo=`. */
  ssoStart: {
    method: "GET",
    path: "/auth/sso/:provider/start",
    norm: SIGN_IN_NORM,
    access: "guest",
  },
  passwordForgot: {
    method: "POST",
    path: "/auth/password/forgot",
    request: z.object({
      email: z.string(),
      captchaToken: z.string().optional(),
    }),
    norm: SIGN_IN_NORM,
    access: "guest",
  },
  passwordReset: {
    method: "POST",
    path: "/auth/password/reset",
    request: z.object({ token: z.string(), password: z.string() }),
    response: loginResultSchema,
    norm: SIGN_IN_NORM,
    access: "guest",
  },
  inviteAccept: {
    method: "POST",
    path: "/auth/invite/accept",
    request: inviteAcceptRequestSchema,
    response: loginResultSchema,
    norm: SIGN_IN_NORM,
    access: "guest",
    errors: [
      "token_expired",
      "conflict",
      "validation",
      "impersonation_forbidden",
    ],
  },
  signUp: {
    method: "POST",
    path: "/auth/signup",
    request: signUpRequestSchema,
    response: loginResultSchema,
    norm: SIGN_IN_NORM,
    access: "guest",
  },
  passwordChangeRequired: {
    method: "POST",
    path: "/auth/password/change-required",
    request: z.object({ password: z.string() }),
    response: loginResultSchema,
    norm: SIGN_IN_NORM,
    access: "signing-in",
  },
  reauth: {
    method: "POST",
    path: "/auth/reauth",
    request: reauthRequestSchema,
    response: reauthSchema,
    norm: SIGN_IN_NORM,
    errors: ["validation", "impersonation_forbidden"],
  },
  sessionExtend: {
    method: "POST",
    path: "/auth/session/extend",
    response: expiresSchema,
    norm: SIGN_IN_NORM,
  },
  logout: {
    method: "POST",
    path: "/auth/logout",
    norm: AUTH_MODEL_NORM,
    access: "guest",
  },
  changePassword: {
    method: "POST",
    path: "/me/password",
    request: z.object({
      currentPassword: z.string(),
      newPassword: z.string(),
    }),
    norm: SIGN_IN_NORM,
    errors: ["validation", "impersonation_forbidden"],
  },
  changeEmail: {
    method: "POST",
    path: "/me/email",
    request: z.object({ email: z.string() }),
    response: challengeSchema,
    norm: SIGN_IN_NORM,
    errors: ["validation", "reauth_required", "impersonation_forbidden"],
  },
  confirmEmail: {
    method: "POST",
    path: "/me/email/verify",
    request: z.object({ code: z.string() }),
    norm: SIGN_IN_NORM,
    errors: ["validation", "impersonation_forbidden"],
  },
  exportData: {
    method: "POST",
    path: "/me/export",
    norm: SIGN_IN_NORM,
    errors: ["impersonation_forbidden"],
  },
  deleteAccount: {
    method: "DELETE",
    path: "/me",
    norm: SIGN_IN_NORM,
    errors: ["last_owner", "reauth_required", "impersonation_forbidden"],
  },
  impersonate: {
    method: "POST",
    path: "/auth/impersonation",
    request: z.object({ userId: z.string(), reason: z.string() }),
    norm: IMPERSONATION_NORM,
    errors: [
      "forbidden",
      "not_found",
      "validation",
      "conflict",
      "reauth_required",
    ],
  },
  stopImpersonation: {
    method: "DELETE",
    path: "/auth/impersonation",
    norm: IMPERSONATION_NORM,
    errors: ["conflict"],
  },
  factorSetupComplete: {
    method: "POST",
    path: "/auth/factor-setup/complete",
    response: loginResultSchema,
    norm: SECURITY_POLICY_NORM,
    access: "signing-in",
  },
  recoveryRequest: {
    method: "POST",
    path: "/auth/recovery-request",
    request: z.object({ comment: z.string() }),
    norm: SECURITY_POLICY_NORM,
    access: "signing-in",
  },
} as const satisfies EndpointMap
