/**
 * Мок профілю `/me` (ADR-0003, ADR-0010, ADR-0012): профіль із правами, ковзна сесія, повторне
 * підтвердження, зміна email і пароля, експорт і видалення даних (GDPR), вихід, вподобання PF11.
 * Обробники бере `createPlatformHandlers` (`lib/mock-auth`); профіль, фото й безпека акаунта —
 * `lib/mock-account`. Ролі й права в профілі — у компанії запиту (`X-Company-Id`, без нього —
 * активна компанія сесії, ADR-0034). Вподобання мок віддає зі списком обраного `chosen` (ADR-0123).
 */
import type { HttpHandler } from "msw/http"

import {
  AUTH_ENDPOINTS,
  meSchema,
  type AuthFactor,
  type Me,
} from "@/registry/lib/auth"
import { DEFAULT_APPEARANCE, type Palette } from "@/registry/lib/appearance"
import {
  mockFactorTypes,
  mockProfile,
  passwordChanged,
} from "@/registry/lib/mock-account"
import { RESEND_SECONDS } from "@/registry/lib/mock-account-state"
import { mockCompanyPalette } from "@/registry/lib/mock-company"
import {
  mockRequestPermissions,
  mockUserRolesIn,
} from "@/registry/lib/mock-company-roles"
import { mockEndpoint } from "@/registry/lib/mock-endpoint"
import { lastOwnerLeaving } from "@/registry/lib/mock-last-owner"
import {
  currentMockUser,
  getMockSession,
  impersonationForbidden,
  json,
  maskEmail,
  mockUsersList,
  newExpiry,
  noContent,
  randomToken,
  removeMockUser,
  sendMockMessage,
  unauthenticated,
  writeMockSession,
  type MockUser,
} from "@/registry/lib/mock-server"
import type { SignInFlow } from "@/registry/lib/mock-sign-in-flow"
import type { EndpointResult } from "@/registry/lib/endpoints"
import {
  PREFERENCES_ENDPOINTS,
  preferencesSchema,
  type Preferences,
} from "@/registry/lib/preferences"

export interface MeMockOptions {
  baseUrl: string
  flow: Pick<
    SignInFlow,
    "findUser" | "reauthRequired" | "weakPassword" | "reused" | "validation"
  >
  /** Код, який мок «надсилає» в листах і приймає в повторному підтвердженні. */
  sentCode: string
  defaultPreferences?: Partial<Preferences>
  /** Палітра бренду (`GET /auth/methods` → `branding`): діє, коли в компанії своєї немає. */
  brandPalette?: () => Palette | undefined
}

const PREFS_KEY = (userId: string) => `erp-ui:mock-preferences:${userId}`

type StoredPreferences = EndpointResult<typeof PREFERENCES_ENDPOINTS.get>

const KEYS = preferencesSchema.keyof().options

/**
 * Запис без `chosen` (зроблений до ADR-0123 чи надісланий вкладкою зі старим кодом): обраним вважаємо все, крім
 * палітри, що збігається з типовою в якійсь із компаній людини. Так само сервер проекту раз обробляє наявні записи.
 */
function withChosen(
  preferences: StoredPreferences,
  typicalPalettes: readonly Palette[],
): StoredPreferences {
  if (preferences.chosen) return preferences
  const { palette } = preferences
  const isTypical = palette !== undefined && typicalPalettes.includes(palette)
  return {
    ...preferences,
    chosen: KEYS.filter(
      (key) =>
        preferences[key] !== undefined && !(key === "palette" && isTypical),
    ),
  }
}

/** Відповідь `GET`: лише обрані значення й список. Необраного стара вкладка не застосує як вибір. */
const onlyChosen = (preferences: StoredPreferences): StoredPreferences => ({
  ...Object.fromEntries(
    KEYS.filter((key) => preferences.chosen?.includes(key)).map((key) => [
      key,
      preferences[key],
    ]),
  ),
  chosen: preferences.chosen,
})

/**
 * Профіль людини з її ролями й правами в компанії запиту (ADR-0034); під «Увійти як…» — лише
 * компанія, де його почали: інших компаній людини перемикач не покаже.
 */
function toMe(
  user: MockUser,
  {
    companyId,
    permissions,
  }: { companyId: string | null; permissions: string[] },
): Me {
  const session = getMockSession()
  const admin = session?.impersonatorId
    ? mockUsersList().find((u) => u.id === session.impersonatorId)
    : undefined
  const bound = session?.impersonationCompanyId
  return meSchema.parse({
    ...user,
    ...(bound
      ? {
          companyId: bound,
          companies: user.companies.filter((company) => company.id === bound),
        }
      : {}),
    roles: mockUserRolesIn(user, companyId),
    permissions,
    ...mockProfile(user),
    factors: mockFactorTypes(user),
    sessionExpiresAt: new Date(session?.expiresAt ?? newExpiry()).toISOString(),
    ...(admin ? { impersonator: { id: admin.id, name: admin.name } } : {}),
  })
}

const token = randomToken

export function createMeHandlers({
  baseUrl,
  flow,
  sentCode,
  defaultPreferences,
  brandPalette,
}: MeMockOptions): HttpHandler[] {
  const { findUser, reauthRequired, weakPassword, reused, validation } = flow

  /** Палітри, які людина бачить без власного вибору: кожної її компанії, інакше бренду, інакше типова. */
  const typicalPalettes = (user: MockUser): Palette[] => {
    const shared = brandPalette?.() ?? DEFAULT_APPEARANCE.palette
    return user.companies.length
      ? user.companies.map(({ id }) => mockCompanyPalette(id) ?? shared)
      : [shared]
  }

  const storePreferences = (user: MockUser, preferences: StoredPreferences) => {
    try {
      globalThis.localStorage?.setItem(
        PREFS_KEY(user.id),
        JSON.stringify(preferences),
      )
    } catch {
      // Не збереглося — мок однаково відповідає успіхом.
    }
  }

  return [
    mockEndpoint(baseUrl, AUTH_ENDPOINTS.sessionExtend, () => {
      const user = currentMockUser()
      if (!user) return unauthenticated()
      return json({
        expiresAt: new Date(
          getMockSession()?.expiresAt ?? newExpiry(),
        ).toISOString(),
      })
    }),

    mockEndpoint(baseUrl, AUTH_ENDPOINTS.reauth, async ({ request }) => {
      const user = currentMockUser()
      if (!user) return unauthenticated()
      // Адміністратор не знає пароля користувача — і не повинен підтверджувати дії за нього.
      const impersonating = impersonationForbidden()
      if (impersonating) return impersonating
      const body = (await request.json()) as {
        password?: string
        method?: AuthFactor
        code?: string
      }
      const ok =
        body.password !== undefined
          ? body.password === user.password
          : body.method === "totp"
            ? body.code === user.totpCode
            : (body.method === "sms" || body.method === "email") &&
              body.code === sentCode
      if (!ok)
        return validation(
          body.password !== undefined
            ? { password: "invalid" }
            : { code: "invalid" },
        )
      const session = getMockSession()
      const grantedUntil = Date.now() + 5 * 60_000
      if (session) writeMockSession({ ...session, reauthUntil: grantedUntil })
      return json({ grantedUntil: new Date(grantedUntil).toISOString() })
    }),

    mockEndpoint(baseUrl, AUTH_ENDPOINTS.changeEmail, async ({ request }) => {
      const user = currentMockUser()
      if (!user) return unauthenticated()
      const denied = impersonationForbidden()
      if (denied) return denied
      const { email } = (await request.json()) as { email?: string }
      if (!email?.includes("@")) return validation({ email: "invalid" })
      if (findUser(email)) return validation({ email: "taken" })
      const reauth = reauthRequired()
      if (reauth) return reauth
      const session = getMockSession()
      if (session) writeMockSession({ ...session, pendingEmail: email })
      sendMockMessage({
        channel: "email",
        to: email,
        kind: "verify",
        code: sentCode,
      })
      return json({
        methods: ["email"],
        method: "email",
        destination: maskEmail(email),
        resendIn: RESEND_SECONDS,
        codeLength: 6,
        secondFactor: false,
      })
    }),

    mockEndpoint(baseUrl, AUTH_ENDPOINTS.confirmEmail, async ({ request }) => {
      const user = currentMockUser()
      const session = getMockSession()
      if (!user) return unauthenticated()
      const denied = impersonationForbidden()
      if (denied) return denied
      if (!session?.pendingEmail) return unauthenticated()
      const { code } = (await request.json()) as { code?: string }
      if (code !== sentCode) return validation({ code: "invalid" })
      sendMockMessage({ channel: "email", to: user.email, kind: "notice" })
      user.email = session.pendingEmail
      writeMockSession({ ...session, pendingEmail: undefined })
      return noContent()
    }),

    mockEndpoint(baseUrl, AUTH_ENDPOINTS.exportData, () => {
      const user = currentMockUser()
      if (!user) return unauthenticated()
      const denied = impersonationForbidden()
      if (denied) return denied
      sendMockMessage({
        channel: "email",
        to: user.email,
        kind: "export",
        link: `${globalThis.location?.origin ?? ""}/export-${token()}.zip`,
      })
      return json({ status: "queued" }, { status: 202 })
    }),

    mockEndpoint(baseUrl, AUTH_ENDPOINTS.deleteAccount, () => {
      const user = currentMockUser()
      if (!user) return unauthenticated()
      // Останній власник (ADR-0127) — до пароля: його не просять, щоб відмовити.
      const denied =
        impersonationForbidden() ?? lastOwnerLeaving(user) ?? reauthRequired()
      if (denied) return denied
      removeMockUser(user.id)
      writeMockSession(null)
      return noContent()
    }),

    mockEndpoint(baseUrl, AUTH_ENDPOINTS.logout, () => {
      writeMockSession(null)
      return noContent()
    }),

    mockEndpoint(baseUrl, AUTH_ENDPOINTS.me, ({ request }) => {
      const user = currentMockUser(request)
      if (!user) return unauthenticated()
      // Як сервер (ADR-0002 §5): з компанією, до якої доступу немає, — відмова навіть у профілі;
      // під «Увійти як…» — і з іншою компанією людини (ADR-0034).
      const access = mockRequestPermissions(request, user)
      if (access instanceof Response) return access
      // Ролі й права — у компанії запиту: після перемикання компанії профіль з правами нової.
      return json(toMe(user, access))
    }),

    mockEndpoint(
      baseUrl,
      AUTH_ENDPOINTS.changePassword,
      async ({ request }) => {
        const user = currentMockUser()
        if (!user) return unauthenticated()
        const denied = impersonationForbidden()
        if (denied) return denied
        const body = (await request.json()) as {
          currentPassword?: string
          newPassword?: string
        }
        if (body.currentPassword !== user.password)
          return validation({ currentPassword: "invalid" })
        if (weakPassword(body.newPassword))
          return validation({ newPassword: "weak" })
        if (reused(user, body.newPassword))
          return validation({ newPassword: "reused" })
        passwordChanged(user, body.newPassword as string)
        return noContent()
      },
    ),

    mockEndpoint(baseUrl, PREFERENCES_ENDPOINTS.get, () => {
      const user = currentMockUser()
      if (!user) return unauthenticated()
      let stored: StoredPreferences | null = null
      try {
        const raw = globalThis.localStorage?.getItem(PREFS_KEY(user.id))
        if (raw) stored = JSON.parse(raw) as StoredPreferences
      } catch {
        // Пошкоджений стан — як у людини без вподобань.
      }
      const preferences = withChosen(
        stored ?? defaultPreferences ?? {},
        typicalPalettes(user),
      )
      // Старий запис обробляємо раз: далі палітра компанії може змінитись, і порівняння дало б інше.
      if (stored && !stored.chosen) storePreferences(user, preferences)
      return json(onlyChosen(preferences))
    }),

    mockEndpoint(baseUrl, PREFERENCES_ENDPOINTS.save, async ({ request }) => {
      const user = currentMockUser()
      if (!user) return unauthenticated()
      const prefs = withChosen(
        (await request.json()) as StoredPreferences,
        typicalPalettes(user),
      )
      storePreferences(user, prefs)
      return json(prefs)
    }),
  ]
}
