import * as React from "react"
import {
  notifyManager,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query"
import {
  useAuthProvider,
  useLocation,
  useNavigate,
} from "@/registry/lib/ra-core"

import { AuthCard, type AuthCardProps } from "@/registry/erp/auth-card"
import { useApiErrorMessage } from "@/registry/hooks/use-api-error-message"
import { clearEmailLinkTokens } from "@/registry/hooks/use-email-link-token"
import { isApiError } from "@/registry/lib/api"
import { setBrandAppearance, type Palette } from "@/registry/lib/appearance"
import {
  isReauthCancelled,
  markReauthCancelled,
} from "@/registry/lib/auth-failure"
import {
  ME_QUERY_KEY,
  type Branding,
  type ErpAuthProvider,
} from "@/registry/lib/auth"
import { COMPANY_QUERY_KEYS } from "@/registry/lib/company"
import { localizedText } from "@/registry/lib/localized-text"
import { useErpUiT, useLanguage, type ErpUiKey } from "@/registry/lib/i18n"
import { isChunkLoadError } from "@/registry/lib/lazy"
import { cn } from "@/registry/lib/utils"

/**
 * Спільне для екранів входу (ADR-0010, ADR-0011): картка по центру, бренд (логотип, палітра, бічна
 * панель, документи), адреси екранів, перехід після входу й тексти помилок полів.
 * Маршрутизація — через ra-core, тож працює з будь-яким роутером.
 */

/** Адреси екранів входу в застосунку; перевизначаються пропсом `paths`. */
export const AUTH_PATHS = {
  login: "/login",
  forgot: "/login/forgot",
  signUp: "/signup",
  callback: "/auth/callback",
}
export type AuthPaths = typeof AUTH_PATHS

export function useErpAuthProvider(): ErpAuthProvider {
  const provider = useAuthProvider<ErpAuthProvider>()
  if (!provider)
    throw new Error(
      "Екрани входу потребують authProvider із lib/auth (createAuthProvider)",
    )
  return provider
}

export const AUTH_METHODS_QUERY_KEY = ["erp-ui", "auth-methods"] as const

/**
 * Що ввімкнено в проекті й бренд (`GET /auth/methods`); кеш на 5 хв. `enabled: false` — не
 * запитувати (напр. `SessionGuard` зі своїм `idleMinutes`).
 */
export function useAuthMethods({ enabled = true }: { enabled?: boolean } = {}) {
  const provider = useErpAuthProvider()
  return useQuery({
    queryKey: AUTH_METHODS_QUERY_KEY,
    queryFn: () => provider.getMethods(),
    staleTime: 5 * 60_000,
    enabled,
  })
}

/** Бренд з сервера (white-label за доменом); undefined — без бренду або ще завантажується. */
export function useBranding(): Branding | undefined {
  return useAuthMethods().data?.branding
}

/** Від чого залежить палітра без вибору людини: хто увійшов, його компанія й бренд. */
const PALETTE_SOURCES = [
  ME_QUERY_KEY,
  COMPANY_QUERY_KEYS.profile,
  AUTH_METHODS_QUERY_KEY,
]

/**
 * Чи прийшли перші відповіді: `waiting` — ще в дорозі або чекають мережі, `failed` — якоїсь не буде. Рахуються лише
 * запити, які хтось на сторінці слухає: покинутий профіль попередньої компанії нової палітри не тримає.
 */
function paletteAnswers(
  queryClient: QueryClient,
): "waiting" | "failed" | "ready" {
  const unanswered = PALETTE_SOURCES.flatMap((queryKey) =>
    queryClient.getQueryCache().findAll({ queryKey, type: "active" }),
  ).filter((query) => query.state.data === undefined)
  if (unanswered.some((query) => query.state.fetchStatus !== "idle"))
    return "waiting"
  return unanswered.some((query) => query.state.status === "error")
    ? "failed"
    : "ready"
}

/**
 * Палітра бренду — типова для всього застосунку (де користувач не обрав свою). Викликати один раз
 * у корені; AuthLayout робить це сам. `override` — палітра компанії (erp/company-settings).
 *
 * Поки профіль людини, профіль компанії чи бренд завантажуються вперше, лишається палітра, яку браузер
 * запам'ятав минулого разу (ADR-0123): інакше кожне відкриття починалось би з типової. Збій її теж не стирає.
 */
export function useBrandAppearance(override?: Palette | null): void {
  const queryClient = useQueryClient()
  const brand = useBranding()?.palette
  const subscribe = React.useCallback(
    (onChange: () => void) =>
      queryClient.getQueryCache().subscribe(notifyManager.batchCalls(onChange)),
    [queryClient],
  )
  const getAnswers = () => paletteAnswers(queryClient)
  const answers = React.useSyncExternalStore(subscribe, getAnswers, getAnswers)
  // Палітра компанії (налаштування компанії, SPEC §6.2) важливіша за бренд сторінки входу.
  const palette = override ?? brand
  React.useEffect(() => {
    // Запит, що почався в цьому ж рендері, `answers` покаже лише в наступному: питаємо кеш ще раз.
    const current = answers === "ready" ? paletteAnswers(queryClient) : answers
    if (!override && current === "waiting") return
    if (!palette && current === "failed") return
    setBrandAppearance(palette ? { palette } : null)
  }, [answers, override, palette, queryClient])
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("")

/** Логотип бренду (світлий і темний варіант) або назва з ініціалами, якщо логотипа немає. */
export function BrandLogo({
  branding,
  className,
}: {
  branding: Branding
  className?: string
}) {
  if (branding.logoUrl)
    return (
      <span
        data-slot="brand-logo"
        className={cn("inline-flex items-center", className)}
      >
        <img
          src={branding.logoUrl}
          alt={branding.name}
          className={cn("h-8 w-auto", branding.logoDarkUrl && "dark:hidden")}
        />
        {branding.logoDarkUrl ? (
          <img
            src={branding.logoDarkUrl}
            alt={branding.name}
            className="hidden h-8 w-auto dark:block"
          />
        ) : null}
      </span>
    )
  return (
    <span
      data-slot="brand-logo"
      className={cn("inline-flex items-center gap-2 font-semibold", className)}
    >
      <span
        aria-hidden
        className="flex size-8 items-center justify-center rounded-md bg-primary text-sm text-primary-foreground"
      >
        {initials(branding.name)}
      </span>
      {branding.name}
    </span>
  )
}

/** Бічна панель бренду на широких екранах: заголовок, текст, декоративне тло. */
function BrandPanel({ branding }: { branding: Branding }) {
  const { language } = useLanguage()
  const panel = branding.panel
  if (!panel) return null
  const text = localizedText(panel.text, language)
  return (
    <aside
      data-slot="brand-panel"
      className="sticky top-0 hidden h-svh flex-col justify-end overflow-hidden bg-primary p-10 text-primary-foreground @5xl:flex"
    >
      {panel.imageUrl ? (
        <img
          src={panel.imageUrl}
          alt=""
          className="absolute inset-0 size-full object-cover opacity-15"
        />
      ) : (
        <div aria-hidden className="absolute -top-24 -right-24">
          <div className="size-96 rounded-full border-2 border-primary-foreground/15" />
          <div className="absolute inset-16 rounded-full border-2 border-primary-foreground/15" />
          <div className="absolute inset-32 rounded-full bg-primary-foreground/10" />
        </div>
      )}
      <div className="relative max-w-md space-y-3">
        <h2 className="text-3xl font-semibold text-balance">
          {localizedText(panel.title, language)}
        </h2>
        {text ? <p className="text-lg text-pretty">{text}</p> : null}
      </div>
    </aside>
  )
}

/** Умови, конфіденційність і підтримка під карткою входу. */
function BrandLinks({ branding }: { branding: Branding }) {
  const t = useErpUiT()
  const links = [
    branding.termsUrl
      ? { href: branding.termsUrl, label: t("auth.brand.terms") }
      : null,
    branding.privacyUrl
      ? { href: branding.privacyUrl, label: t("auth.brand.privacy") }
      : null,
    branding.supportEmail
      ? {
          href: `mailto:${branding.supportEmail}`,
          label: t("auth.brand.support", { email: branding.supportEmail }),
        }
      : null,
  ].filter((link) => link !== null)
  if (!links.length) return null
  return (
    <nav aria-label={t("auth.brand.legal")}>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {links.map((link) => (
          <li key={link.href}>
            <a
              href={link.href}
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** Куди після входу: сторінка, з якої ra-core перенаправив на вхід, або `fallback`. */
export function useLoginTarget(fallback = "/"): string {
  const location = useLocation()
  const state = location.state as
    { nextPathname?: string; nextSearch?: string } | null | undefined
  return state?.nextPathname
    ? state.nextPathname + (state.nextSearch ?? "")
    : fallback
}

/** Перехід після входу (див. useLoginTarget). */
export function useAfterLogin(fallback = "/") {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const target = useLoginTarget(fallback)
  return React.useCallback(() => {
    // Права й доступи попереднього користувача більше не дійсні, токени листів у вкладці — теж.
    void queryClient.invalidateQueries({ queryKey: ["auth"] })
    clearEmailLinkTokens()
    navigate(target, { replace: true })
  }, [navigate, queryClient, target])
}

/**
 * Ключ рядка за кодом поля: код — `too_long` (ADR-0111), ключ — `tooLong`. Попереднє написання коду
 * (`tooLong`) збігається з ключем, тож сервер зі старими кодами дає той самий текст.
 */
const fieldErrorKey = (code: string) =>
  code.replace(/_([a-z0-9])/g, (_match, letter: string) => letter.toUpperCase())

/** Текст помилки поля з `fieldErrors` сервера (`weak`, `taken`…) мовою інтерфейсу. */
export function useFieldError(): (
  error: unknown,
  field: string,
) => string | null {
  const t = useErpUiT()
  return React.useCallback(
    (error: unknown, field: string) => {
      if (!isApiError(error)) return null
      const code = error.fieldErrors?.[field]
      if (!code) return null
      const key = `auth.fieldErrors.${fieldErrorKey(code)}` as ErpUiKey
      const text = t(key)
      return text === key ? t("auth.fieldErrors.invalid") : text
    },
    [t],
  )
}

// Позначки скасованого підтвердження живуть у lib/auth-failure: їх ставить і діалог легкого набору (ADR-0119).
export { isReauthCancelled, markReauthCancelled }

/**
 * Загальний текст помилки для банера над формою. Скасоване повторне підтвердження — «дію не
 * виконано», а не «не вдалося увійти».
 */
export function useAuthErrorText(): (error: unknown) => string {
  const t = useErpUiT()
  const apiMessage = useApiErrorMessage()
  return React.useCallback(
    (error: unknown) => {
      if (isReauthCancelled(error)) return t("auth.reauth.cancelled")
      // Чанк API платформи не завантажився (ADR-0092): справа не у вході, а в сторінці — свій текст.
      if (isChunkLoadError(error)) return apiMessage(error)
      return isApiError(error) &&
        (error.status === 0 || error.status >= 500 || error.status === 429)
        ? apiMessage(error)
        : t("auth.failed", { message: apiMessage(error) })
    },
    [t, apiMessage],
  )
}

/**
 * Картка екрана входу (erp/auth-card) з брендом (`GET /auth/methods` → `branding`): логотип над карткою,
 * палітра, бічна панель на широких екранах, посилання на документи й підтримку; назва бренду — у заголовку
 * вкладки. Фокус на заголовку при зміні кроку — у картці. `branded={false}` — без бренду (напр. сторінка
 * стороннього провайдера в демо).
 */
export function AuthLayout({
  title,
  description,
  logo,
  footer,
  branded = true,
  className,
  children,
}: Omit<AuthCardProps, "aside" | "documentTitle"> & {
  branded?: boolean
}) {
  const brand = useBranding()
  const branding = branded ? brand : undefined
  useBrandAppearance()
  return (
    <AuthCard
      title={title}
      description={description}
      documentTitle={branding ? `${title} · ${branding.name}` : title}
      logo={
        logo ??
        (branding ? (
          <div className="flex justify-center">
            <BrandLogo branding={branding} />
          </div>
        ) : null)
      }
      footer={
        <>
          {footer}
          {branding ? <BrandLinks branding={branding} /> : null}
        </>
      }
      aside={branding?.panel ? <BrandPanel branding={branding} /> : null}
      className={className}
    >
      {children}
    </AuthCard>
  )
}

/** Роздільник «або» між способами входу. */
export function AuthDivider() {
  const t = useErpUiT()
  return (
    <div
      className="flex items-center gap-3 text-xs text-muted-foreground uppercase"
      aria-hidden
    >
      <span className="h-px flex-1 bg-border" />
      {t("auth.or")}
      <span className="h-px flex-1 bg-border" />
    </div>
  )
}
