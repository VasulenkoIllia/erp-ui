import { useMemo } from "react"
import { useLocation as useRouterLocation } from "react-router"

import { MODULE_IDS, type ModuleId } from "@/registry/lib/icons"

/** Сторінки демо в оболонці (React Router; ra-core створює HashRouter, тож адреси — `/#/primitives`). */
export const ROUTES = {
  appearance: "/",
  primitives: "/primitives",
  formats: "/formats",
  fields: "/fields",
  forms: "/forms",
  pickers: "/pickers",
  selection: "/selection",
  lightAccess: "/light-access",
  lightLists: "/light-lists",
  lightAppearance: "/light-appearance",
  lightBoards: "/light-boards",
  icons: "/icons",
  cursors: "/cursors",
  shortcuts: "/shortcuts",
  wizard: "/wizard",
  importExport: "/import-export",
  realtime: "/realtime",
  document: "/document",
  documentLines: "/document-lines",
  documentForm: "/document-form",
  documentFlow: "/document-flow",
  print: "/print",
  partyDetails: "/party-details",
  documentGenerator: "/document-generator",
  richText: "/rich-text",
  timeline: "/timeline",
  email: "/email",
  trash: "/trash",
  setup: "/setup",
  states: "/states",
  data: "/data",
  organizations: "/organizations",
  board: "/board",
  calendar: "/calendar",
  photos: "/photos",
  recurrence: "/recurrence",
  inbox: "/notifications",
  security: "/settings/security",
  users: "/settings/users",
  roles: "/settings/roles",
  company: "/settings/company",
  numbering: "/settings/numbering",
  periodLock: "/settings/period-lock",
  profile: "/settings/profile",
  notifications: "/settings/notifications",
  securityPolicy: "/settings/security-policy",
  audit: "/settings/audit",
  integrations: "/settings/integrations",
} as const
export type Route = keyof typeof ROUTES

/** Екрани входу поза оболонкою (erp/login-screen, erp/account-recovery, erp/sign-up-screen, erp/login-form). */
export const AUTH_ROUTES = {
  login: "/login",
  forgot: "/login/forgot",
  reset: "/login/reset",
  invite: "/login/invite",
  link: "/login/link",
  signUp: "/signup",
  callback: "/auth/callback",
  /** Демо-сторінка провайдера SSO (справжній провайдер — Google, Apple). */
  mockSso: "/mock-sso",
  /** Вхід і новий пароль для свого сервера проекту (erp/login-form, ADR-0099): демо-сервер у сторінці. */
  lightLogin: "/light/login",
  lightPassword: "/light/password",
} as const
export type AuthRoute = keyof typeof AUTH_ROUTES

export const LOGIN_PATH = AUTH_ROUTES.login

/** Модулі кіта в демо (ADR-0025): початок адрес модуля — `basePath` його фабрики. */
export const MODULE_ROUTES = {
  contacts: "/m/B1",
  salesModule: "/m/B3",
  invoicesModule: "/m/K2",
  paymentsModule: "/m/K4",
  usersModule: "/m/A2",
  companyModule: "/m/A1",
  auditModule: "/m/A5",
  notificationsModule: "/m/N5",
  dictionariesModule: "/m/A6",
  importExportModule: "/m/A4",
  timelineModule: "/m/N1",
  tasksModule: "/m/I1",
  dealsModule: "/m/B2",
} as const
export type KitModuleKey = keyof typeof MODULE_ROUTES

/**
 * Сторінка демо, екран входу, картка рахунку (/data/inv-00001), картка організації
 * (/organizations/org-001), сторінка модуля кіта (/m/B1/contacts, /m/A2/users, /m/A1/currencies, /m/A5/audit, /m/N5/inbox, /m/A6/taxes, /m/A4/import-export, /m/N1/my-activities, /m/I1/tasks, /m/B2/deals, /m/B3/quotes, /m/K2/invoices, /m/K4/payments — маршрути модуля) або
 * заглушка модуля ERP (/m/K3).
 */
export type Location =
  | { route: Route }
  | { route: "auth"; screen: AuthRoute }
  | { route: "invoice"; id: string }
  | { route: "organization"; id: string }
  | { route: "kitModule"; moduleKey: KitModuleKey }
  | { route: "module"; moduleId: ModuleId }

export const moduleHref = (id: ModuleId) => `/m/${id}`

/** Картка рахунку стрес-сторінки (шаблон Object Page, ADR-0019): `/data/<id>`. */
const INVOICE_PREFIX = `${ROUTES.data}/`
export const invoiceHref = (id: string) =>
  `${INVOICE_PREFIX}${encodeURIComponent(id)}`

/** Картка організації (шаблон Object Page з вкладками, ADR-0024): `/organizations/<id>`. */
const ORGANIZATION_PREFIX = `${ROUTES.organizations}/`
export const organizationHref = (id: string) =>
  `${ORGANIZATION_PREFIX}${encodeURIComponent(id)}`

/** Стан переходу зі списку на картку: з ним «До списку рахунків» повертає фільтри, вид і вкладку. */
export const invoiceLinkState = (listSearch: string) => ({ listSearch })

/** Рядок запиту списку зі стану переходу; чужий чи зіпсований стан — список без параметрів. */
export function listSearchOf(state: unknown): string {
  if (typeof state !== "object" || state === null || !("listSearch" in state))
    return ""
  const { listSearch } = state
  return typeof listSearch === "string" && listSearch.startsWith("?")
    ? listSearch
    : ""
}

/** Зіпсований `%` в адресі — id як є: картка покаже «не знайдено», а не впаде. */
function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

export function parsePath(pathname: string): Location {
  const auth = (Object.keys(AUTH_ROUTES) as AuthRoute[]).find(
    (r) => AUTH_ROUTES[r] === pathname,
  )
  if (auth) return { route: "auth", screen: auth }
  const invoice = pathname.startsWith(INVOICE_PREFIX)
    ? pathname.slice(INVOICE_PREFIX.length)
    : ""
  if (invoice && !invoice.includes("/"))
    return { route: "invoice", id: decodeSegment(invoice) }
  const organization = pathname.startsWith(ORGANIZATION_PREFIX)
    ? pathname.slice(ORGANIZATION_PREFIX.length)
    : ""
  if (organization && !organization.includes("/"))
    return { route: "organization", id: decodeSegment(organization) }
  const kitModule = (Object.keys(MODULE_ROUTES) as KitModuleKey[]).find(
    (key) =>
      pathname === MODULE_ROUTES[key] ||
      pathname.startsWith(`${MODULE_ROUTES[key]}/`),
  )
  if (kitModule) return { route: "kitModule", moduleKey: kitModule }
  const m = /^\/m\/([A-Z]+\d+)$/.exec(pathname)
  if (m && MODULE_IDS.includes(m[1] as ModuleId))
    return { route: "module", moduleId: m[1] as ModuleId }
  const found = (Object.keys(ROUTES) as Route[]).find(
    (r) => ROUTES[r] === pathname,
  )
  return { route: found ?? "appearance" }
}

export function useLocation(): Location {
  const { pathname } = useRouterLocation()
  return useMemo(() => parsePath(pathname), [pathname])
}

/** Параметр рядка запиту (`?token=…`) поточної адреси. */
export function useSearchParam(name: string): string | null {
  const { search } = useRouterLocation()
  return useMemo(() => new URLSearchParams(search).get(name), [search, name])
}
