import { useQueryClient } from "@tanstack/react-query"
import {
  Bell,
  Blocks,
  Building,
  Building2,
  Calendar,
  CalendarDays,
  ClipboardCheck,
  Database,
  FileCheck2,
  FileSpreadsheet,
  Hash,
  Images,
  KeyRound,
  LockKeyhole,
  Inbox,
  Kanban,
  Repeat,
  KeySquare,
  Keyboard,
  Languages,
  LayoutTemplate,
  ListChecks,
  ListFilter,
  ListTree,
  ListOrdered,
  Mail,
  MessagesSquare,
  MousePointerClick,
  PaintRoller,
  Palette,
  Printer,
  FileText,
  Handshake,
  RadioTower,
  ReceiptText,
  ScrollText,
  Shapes,
  ShieldCheck,
  ShieldEllipsis,
  SquareKanban,
  SwatchBook,
  TextCursorInput,
  TextSearch,
  Trash2,
  UserRound,
  Users,
  Webhook,
  Workflow,
} from "lucide-react"
import { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import type { TFunction } from "i18next"
import { useTranslation } from "react-i18next"
import {
  Link,
  useNavigate,
  useLocation as useRouterLocation,
} from "react-router"
import { toast } from "sonner"

import { useSignOut } from "@/registry/erp/app-gate"
import {
  AppShell,
  type NavGroup,
  type RenderLink,
} from "@/registry/erp/app-shell"
import {
  CommandPalette,
  CommandPaletteTrigger,
  useCommandPaletteShortcut,
  type PaletteCommand,
} from "@/registry/erp/command-palette"
import { useBrandAppearance } from "@/registry/erp/auth-layout"
import { CompanySwitcher } from "@/registry/erp/company-switcher"
import { ErrorBoundary, ReloadPageAction } from "@/registry/erp/error-boundary"
import { LoadingFallback, PageStateMain } from "@/registry/erp/page-state"
import { RealtimeSync } from "@/registry/erp/realtime-sync"
import { SessionGuard } from "@/registry/erp/session-guard"
import { ShortcutsHelp } from "@/registry/erp/shortcuts-help"
import { InboxBell } from "@/registry/erp/notification-inbox"
import { UserMenu } from "@/registry/erp/user-menu"
import { useBreakpoint } from "@/registry/hooks/use-breakpoint"
import { useCompany } from "@/registry/hooks/use-company"
import { useCompanyProfile } from "@/registry/hooks/use-company-profile"
import { useMe } from "@/registry/hooks/use-me"
import { useProjectPalette } from "@/registry/hooks/use-project-palette"
import { useShortcut } from "@/registry/hooks/use-shortcut"
import {
  DENSITIES,
  PALETTES,
  setAppearance,
  THEME_MODES,
} from "@/registry/lib/appearance"
import {
  useErpUiT,
  useLanguage,
  useProjectLanguages,
} from "@/registry/lib/i18n"
import { ukModules } from "@/registry/lib/i18n-uk-modules"
import { ukShortcuts } from "@/registry/lib/i18n-uk-shortcuts"
import { LANGUAGE_NAMES } from "@/registry/lib/language-names"
import { isChunkLoadError, whenIdle } from "@/registry/lib/lazy"
import type { MockMessage } from "@/registry/lib/mock-server"
import { moduleNavItems } from "@/registry/lib/module"
import { syncPreferences } from "@/registry/lib/preferences"
import { SHORTCUTS, type ProjectShortcut } from "@/registry/lib/shortcuts"
import {
  ACTION_ICONS,
  IconProvider,
  MODULE_ICONS,
  SHELL_ICONS,
  STATUS_ICONS,
} from "@/registry/lib/icons"
import { cn } from "@/registry/lib/utils"
import { Button, buttonVariants } from "@/registry/ui/button"
import { DropdownMenuItem } from "@/registry/ui/dropdown-menu"
import { Toaster } from "@/registry/ui/sonner"
import { TooltipProvider } from "@/registry/ui/tooltip"

import { apiClient } from "@/data/providers"
import { ERP_EXAMPLE } from "@/fixtures"
import { OpenHelpContext } from "@/help-context"
import { kitModuleNavId, kitModuleOf, KitModuleRoutes } from "@/kit-modules"
import { MOCK_RESOURCES } from "@/mocks/resources"
import { useLanguageFallbackNotice } from "@/i18n/fallback-notice"
import {
  AuthPage,
  DevPanel,
  ImpersonationBanner,
  InvoicePage,
  ModulePage,
  OrganizationPage,
  PAGES,
  preloadPage,
} from "@/pages/lazy-pages"
import {
  listSearchOf,
  LOGIN_PATH,
  moduleHref,
  ROUTES,
  useLocation,
  type Location,
  type Route,
} from "@/router"

const PAGE_ICONS: Record<Route, typeof Palette> = {
  appearance: Palette,
  primitives: Blocks,
  formats: Languages,
  fields: CalendarDays,
  forms: ClipboardCheck,
  pickers: TextSearch,
  selection: SwatchBook,
  lightAccess: KeyRound,
  lightLists: ListFilter,
  lightAppearance: PaintRoller,
  lightBoards: SquareKanban,
  icons: Shapes,
  cursors: MousePointerClick,
  shortcuts: Keyboard,
  wizard: ListOrdered,
  importExport: FileSpreadsheet,
  realtime: RadioTower,
  document: FileCheck2,
  documentLines: ReceiptText,
  documentForm: ListTree,
  documentFlow: Workflow,
  print: Printer,
  partyDetails: Handshake,
  documentGenerator: FileText,
  richText: TextCursorInput,
  timeline: MessagesSquare,
  email: Mail,
  trash: Trash2,
  setup: ListChecks,
  states: LayoutTemplate,
  data: Database,
  organizations: Building,
  board: Kanban,
  calendar: Calendar,
  photos: Images,
  recurrence: Repeat,
  inbox: Inbox,
  security: ShieldCheck,
  users: Users,
  roles: KeySquare,
  company: Building2,
  numbering: Hash,
  periodLock: LockKeyhole,
  profile: UserRound,
  notifications: Bell,
  securityPolicy: ShieldEllipsis,
  audit: ScrollText,
  integrations: Webhook,
}

/** Картки записів: сторінка-список, якій вони належать (позначка в навігації, крихти). */
const RECORD_LISTS = {
  invoice: "data",
  organization: "organizations",
} as const satisfies Record<string, Route>
type RecordLocation = Extract<Location, { route: keyof typeof RECORD_LISTS }>
const isRecord = (location: Location): location is RecordLocation =>
  location.route in RECORD_LISTS

/** Пункт навігації сторінки: заглушка модуля, модуль кіта, картка — її список, решта — розділ. */
function activeNavId(location: Location, pathname: string) {
  if (location.route === "module") return location.moduleId
  if (location.route === "kitModule")
    return kitModuleNavId(location.moduleKey, pathname)
  return isRecord(location) ? RECORD_LISTS[location.route] : location.route
}

/** Ключ межі помилок — сторінка: перехід на іншу скидає помилку попередньої. */
function pageKey(location: Location, pathname: string) {
  if (isRecord(location)) return `${location.route}/${location.id}`
  return location.route === "kitModule"
    ? pathname
    : activeNavId(location, pathname)
}

/** Розділи в нижній панелі телефона. */
const MOBILE_PAGES: Route[] = ["appearance", "primitives", "formats", "states"]
/** Короткі підписи нижньої панелі: повні назви в en обрізаються на телефоні (`NavItem.shortLabel`). */
const SHORT_PAGES = ["appearance", "primitives", "formats", "states"] as const
const isShortPage = (route: Route): route is (typeof SHORT_PAGES)[number] =>
  (SHORT_PAGES as readonly Route[]).includes(route)

// Чанк сторінки вантажимо, щойно на посилання навели чи сфокусувались (ADR-0009).
const renderLink: RenderLink = (href) => (
  <Link
    to={href}
    onPointerEnter={() => {
      preloadPage(href)
    }}
    onFocus={() => {
      preloadPage(href)
    }}
  />
)

/** Вподобання з сервера (PF11): після входу — застосувати, далі зберігати кожну зміну. */
function usePreferencesSync(userId: string | undefined) {
  useEffect(() => {
    if (!userId) return
    let stop: (() => void) | undefined
    let active = true
    void syncPreferences(apiClient).then((unsubscribe) => {
      if (active) stop = unsubscribe
      else unsubscribe()
    })
    return () => {
      active = false
      stop?.()
    }
  }, [userId])
}

export function App() {
  const { t } = useTranslation()
  const location = useLocation()
  const { data: me } = useMe()
  // Сторінка палітри проекту — про проект зі своїм сервером: там немає ні вподобань PF11, ні палітри компанії.
  const ownServerPage = location.route === "lightAppearance"
  usePreferencesSync(ownServerPage ? undefined : me?.id)
  useProjectPalette(ownServerPage ? undefined : null)
  // Палітра бренду (white-label) — типова, поки користувач не обрав свою.
  // Палітра компанії (налаштування компанії) — типова, поки користувач не обрав свою.
  const company = useCompanyProfile(Boolean(me))
  useBrandAppearance(company.data?.palette)
  const queryClient = useQueryClient()
  const breakpoint = useBreakpoint()
  useMockMessages()
  useLanguageFallbackNotice()
  const devPanel = (
    <ErrorBoundary
      fallback={(retry) => (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("app.devPanelFailed")}
          title={t("app.devPanelFailed")}
          onClick={retry}
        >
          <STATUS_ICONS.warning aria-hidden />
        </Button>
      )}
    >
      <Suspense fallback={null}>
        <DevPanel
          resources={MOCK_RESOURCES}
          compact={location.route !== "auth" && breakpoint !== "desktop"}
          onChange={() => {
            void queryClient.invalidateQueries()
          }}
        />
      </Suspense>
    </ErrorBoundary>
  )

  return (
    <IconProvider>
      <TooltipProvider>
        {location.route === "auth" ? (
          // Стан помилки — на місці всієї сторінки входу: h1 у <main>, як у createAuthRoutes.
          <ErrorBoundary
            key={location.screen}
            headingLevel={1}
            frame={(content) => <PageStateMain>{content}</PageStateMain>}
          >
            <Suspense fallback={<LoadingFallback className="mt-24" />}>
              <AuthPage screen={location.screen} devPanel={devPanel} />
            </Suspense>
          </ErrorBoundary>
        ) : (
          <Shell location={location} devPanel={devPanel} />
        )}
      </TooltipProvider>
      <Toaster />
    </IconProvider>
  )
}

/** «Надіслані» мок-сервером SMS і листи — як сповіщення телефона чи пошти (лише демо). */
function useMockMessages() {
  const { t } = useTranslation("demo", { keyPrefix: "authDemo" })
  useEffect(() => {
    let stop: (() => void) | undefined
    let active = true
    // Мок-сервер — окремий чанк поза бюджетом першого екрана; на старті його вже завантажено.
    import("@/registry/lib/mock-server")
      .then(({ subscribeMockMessages }) => {
        if (!active) return
        stop = subscribeMockMessages((message) => {
          showMockMessage(message, t)
        })
      })
      .catch((error: unknown) => {
        console.error("demo: mock messages unavailable", error)
      })
    return () => {
      active = false
      stop?.()
    }
  }, [t])
}

function showMockMessage(
  message: MockMessage,
  t: TFunction<"demo", "authDemo">,
) {
  const options = { duration: 15_000 }
  if (message.channel === "sms") {
    toast(t("smsToast", { to: message.to, code: message.code ?? "" }), options)
    return
  }
  if (message.kind === "notice") {
    toast(t("noticeToast", { to: message.to }), options)
    return
  }
  if (message.kind === "export") {
    toast(t("exportToast", { to: message.to }), options)
    return
  }
  if (message.kind === "recovery") {
    toast(t("recoveryToast", { to: message.to }), options)
    return
  }
  if (message.kind === "factors_reset") {
    toast(t("factorsResetToast", { to: message.to }), {
      ...options,
      description: message.detail,
    })
    return
  }
  if (message.kind === "new_sign_in") {
    toast(t("newSignInToast", { to: message.to }), {
      ...options,
      description: message.detail,
    })
    return
  }
  const link = message.link
  toast(t("emailToast", { to: message.to }), {
    ...options,
    description: message.code
      ? t("emailCode", { code: message.code })
      : undefined,
    action: link
      ? {
          label: t("openLink"),
          onClick: () => {
            window.location.assign(link)
          },
        }
      : undefined,
  })
}

function Shell({
  location,
  devPanel,
}: {
  location: Exclude<Location, { route: "auth" }>
  devPanel: React.ReactNode
}) {
  const { t } = useTranslation()
  const kitT = useErpUiT(ukModules, ukShortcuts)
  const navigate = useNavigate()
  const { language } = useLanguage()
  // Крихта «Дані й моки» з картки веде до списку з тими ж фільтрами, що й «До списку».
  const routerLocation = useRouterLocation()
  const { pathname } = routerLocation
  const routerState: unknown = routerLocation.state
  const signOut = useSignOut()
  const breakpoint = useBreakpoint()
  const meQuery = useMe()
  const me = meQuery.data
  const [company, setCompany] = useCompany()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const openPalette = useCallback(() => {
    setPaletteOpen(true)
  }, [])
  useCommandPaletteShortcut(openPalette)
  const [helpOpen, setHelpOpen] = useState(false)
  const [helpExtra, setHelpExtra] = useState<readonly ProjectShortcut[]>()
  const openHelp = useCallback((extra?: readonly ProjectShortcut[]) => {
    setHelpExtra(extra)
    setHelpOpen(true)
  }, [])
  useShortcut(SHORTCUTS.help, openHelp)
  // Екран входу — заздалегідь: вихід чи кінець сесії не показують спінер на весь екран.
  useEffect(
    () =>
      whenIdle(() => {
        void AuthPage.preload()
      }),
    [],
  )

  const permissions = me?.permissions
  const nav = useMemo<NavGroup[]>(
    () => [
      {
        id: "kit",
        label: t("nav.kit"),
        items: (Object.keys(ROUTES) as Route[]).map((route) => ({
          id: route,
          label: t(`app.pages.${route}`),
          href: ROUTES[route],
          icon: PAGE_ICONS[route],
          mobile: MOBILE_PAGES.includes(route),
          shortLabel: isShortPage(route)
            ? t(`app.pagesShort.${route}`)
            : undefined,
        })),
      },
      {
        id: "erp",
        label: t("nav.erp"),
        // Модуль кіта (B1, B2, B3, I1, K2, K4, A2, A1, A4, A5, A6, N1, N5) — своїми пунктами; решта — заглушки розділів.
        items: ERP_EXAMPLE.flatMap(({ id, badge }) => {
          const kitModule = kitModuleOf(id)
          return kitModule
            ? moduleNavItems(kitModule.nav, language, permissions)
            : [
                {
                  id,
                  label: kitT(`modules.${id}`),
                  href: moduleHref(id),
                  icon: MODULE_ICONS[id],
                  badge,
                },
              ]
        }),
      },
    ],
    [t, kitT, language, permissions],
  )

  const languages = useProjectLanguages()
  const commands = useMemo<PaletteCommand[]>(() => {
    const pages = nav.flatMap((group) =>
      group.items.map((item) => ({
        id: `go-${item.id}`,
        label: item.label,
        group: group.id === "kit" ? t("commands.pages") : t("commands.modules"),
        icon: item.icon,
        keywords: [item.id],
        onSelect: () => {
          void navigate(item.href)
        },
      })),
    )
    const actions: PaletteCommand[] = [
      {
        id: "shortcuts-help",
        label: kitT("shortcuts.items.help"),
        group: t("commands.actions"),
        icon: SHELL_ICONS.shortcuts,
        keywords: ["?", "довідка", "клавіші", "help", "shortcuts", "keyboard"],
        onSelect: openHelp,
      },
      {
        id: "create-invoice",
        label: t("commands.createInvoice"),
        group: t("commands.actions"),
        icon: ACTION_ICONS.create,
        keywords: ["K2", "invoice", "рахунок"],
        onSelect: () => {
          toast.success(t("commands.invoiceCreated"))
        },
      },
    ]
    const appearance: PaletteCommand[] = [
      ...THEME_MODES.map((theme) => ({
        id: `theme-${theme}`,
        label: t("commands.theme", { name: kitT(`themes.${theme}`) }),
        group: t("commands.appearance"),
        icon:
          theme === "dark"
            ? SHELL_ICONS.themeDark
            : theme === "light"
              ? SHELL_ICONS.themeLight
              : SHELL_ICONS.themeSystem,
        onSelect: () => {
          setAppearance({ theme })
        },
      })),
      ...PALETTES.map((palette) => ({
        id: `palette-${palette}`,
        label: t("commands.palette", { name: kitT(`palettes.${palette}`) }),
        group: t("commands.appearance"),
        icon: SHELL_ICONS.palette,
        onSelect: () => {
          setAppearance({ palette })
        },
      })),
      ...DENSITIES.map((density) => ({
        id: `density-${density}`,
        label: t("commands.density", { name: kitT(`densities.${density}`) }),
        group: t("commands.appearance"),
        icon: SHELL_ICONS.density,
        onSelect: () => {
          setAppearance({ density })
        },
      })),
      // Одна мова проекту — команд мови немає, як і пункту «Мова» в меню користувача.
      ...(languages.length > 1 ? languages : []).map((language) => ({
        id: `language-${language}`,
        label: t("commands.language", { name: LANGUAGE_NAMES[language] }),
        group: t("commands.appearance"),
        icon: SHELL_ICONS.language,
        keywords: ["language", "мова"],
        onSelect: () => {
          setAppearance({ language })
        },
      })),
    ]
    return [...pages, ...actions, ...appearance]
  }, [nav, t, kitT, navigate, openHelp, languages])

  // Картка запису — частина своєї сторінки-списку («Дані й моки», «Організації»): та сама
  // позначка в навігації.
  const record = isRecord(location) ? location : null
  const kitModule = location.route === "kitModule" ? location : null
  const activeId = activeNavId(location, pathname)
  const group = nav.find((g) => g.items.some((item) => item.id === activeId))
  const current = group?.items.find((item) => item.id === activeId)
  const Page =
    PAGES[
      location.route === "module" ||
      location.route === "kitModule" ||
      isRecord(location)
        ? "appearance"
        : location.route
    ]

  return (
    <>
      <AppShell
        nav={nav}
        activeId={activeId}
        renderLink={renderLink}
        banner={
          me?.impersonator ? (
            <ErrorBoundary
              fallback={(retry, error) => (
                // Без чанка смуги — хоча б від чийого імені робота (ADR-0011).
                <div
                  role="alert"
                  className="flex flex-wrap items-center gap-3 bg-warning-soft px-4 py-2 text-sm font-medium text-warning-foreground"
                >
                  <p className="min-w-0 flex-1">
                    {kitT("auth.impersonation.banner", { name: me.name })}
                  </p>
                  {isChunkLoadError(error) ? (
                    <ReloadPageAction size="sm" variant="outline" />
                  ) : null}
                  <Button variant="outline" size="sm" onClick={retry}>
                    {kitT("pageState.error.retry")}
                  </Button>
                </div>
              )}
            >
              <Suspense fallback={null}>
                <ImpersonationBanner
                  onStopped={() => {
                    void navigate(ROUTES.users)
                  }}
                />
              </Suspense>
            </ErrorBoundary>
          ) : null
        }
        breadcrumbs={[
          { label: group?.label ?? "" },
          record
            ? {
                label: current?.label ?? "",
                href: `${ROUTES[RECORD_LISTS[record.route]]}${listSearchOf(routerState)}`,
              }
            : {
                label: current?.label ?? "",
                // Картка модуля — крихта до її списку (фільтри повертає «До списку» картки).
                href:
                  kitModule && pathname !== current?.href
                    ? current?.href
                    : undefined,
              },
          ...(record ? [{ label: t(`app.pages.${record.route}`) }] : []),
        ]}
        header={
          me && company ? (
            <CompanySwitcher
              companies={me.companies}
              value={company}
              onValueChange={setCompany}
            />
          ) : null
        }
        actions={
          <>
            <CommandPaletteTrigger
              compact={breakpoint !== "desktop"}
              className={breakpoint === "desktop" ? "w-64" : undefined}
              onClick={openPalette}
            />
            {devPanel}
            {me ? (
              <>
                <InboxBell
                  onNavigate={(link) => {
                    void navigate(link)
                  }}
                  onShowAll={() => {
                    void navigate(ROUTES.inbox)
                  }}
                />
                <UserMenu
                  user={{
                    name: me.name,
                    email: me.email,
                    avatarUrl: me.avatarUrl,
                  }}
                  onSignOut={signOut}
                  showCompanyPalette
                >
                  <DropdownMenuItem
                    onClick={() => {
                      void navigate(ROUTES.profile)
                    }}
                  >
                    <SHELL_ICONS.user aria-hidden />
                    {t("user.profile")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      void navigate(ROUTES.security)
                    }}
                  >
                    <ACTION_ICONS.settings aria-hidden />
                    {t("app.pages.security")}
                  </DropdownMenuItem>
                </UserMenu>
              </>
            ) : meQuery.isError ||
              (meQuery.isFetching && meQuery.errorUpdateCount > 0) ? (
              // Профіль не завантажився (мережа, 5xx): людина, можливо, увійшла — «Увійти» збило б її.
              <Button
                variant="outline"
                size="sm"
                title={t("app.meFailed")}
                aria-busy={meQuery.isFetching || undefined}
                onClick={() => {
                  if (!meQuery.isFetching) void meQuery.refetch()
                }}
              >
                <ACTION_ICONS.refresh aria-hidden />
                {t("app.meRetry")}
              </Button>
            ) : (
              <Link
                to={LOGIN_PATH}
                onPointerEnter={() => {
                  preloadPage(LOGIN_PATH)
                }}
                onFocus={() => {
                  preloadPage(LOGIN_PATH)
                }}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                )}
              >
                <SHELL_ICONS.signIn aria-hidden />
                {t("app.signIn")}
              </Link>
            )}
          </>
        }
      >
        {/* Стан помилки замінює всю сторінку з її h1 — тож сам h1. */}
        <ErrorBoundary key={pageKey(location, pathname)} headingLevel={1}>
          <OpenHelpContext value={openHelp}>
            <Suspense fallback={<LoadingFallback />}>
              {location.route === "module" ? (
                <ModulePage moduleId={location.moduleId} />
              ) : kitModule ? (
                <KitModuleRoutes moduleKey={kitModule.moduleKey} />
              ) : location.route === "invoice" ? (
                <InvoicePage id={location.id} />
              ) : location.route === "organization" ? (
                <OrganizationPage id={location.id} />
              ) : (
                <Page />
              )}
            </Suspense>
          </OpenHelpContext>
        </ErrorBoundary>
      </AppShell>
      {me ? <SessionGuard /> : null}
      {me ? <RealtimeSync /> : null}
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        commands={commands}
      />
      <ShortcutsHelp
        open={helpOpen}
        onOpenChange={setHelpOpen}
        extra={helpExtra}
      />
    </>
  )
}
