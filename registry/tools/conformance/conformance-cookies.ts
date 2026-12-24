/**
 * Cookie сесії й чужий сайт (ADR-0113, п. 1 і 9). Запити тут — руками, з `Set-Cookie` входу: сценарію треба
 * бачити атрибути cookie й слати стару cookie після виходу. Для сесії не в cookie ці сценарії — у `skip`.
 */
import { COMPANY_HEADER } from "@/lib/api"
import { AUTH_ENDPOINTS } from "@/lib/auth-core"
import {
  endpointPath,
  type Endpoint,
  type EndpointParams,
} from "@/lib/endpoints"
import { RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"

import {
  cookieHeader,
  CookieJar,
  siteHeaders,
  type ParsedCookie,
} from "./conformance-driver"
import {
  ConformanceFailure,
  expectRule,
  expectStatus,
  listOf,
  reached,
  REQUEST_TIMEOUT_MS,
} from "./conformance-http"
import {
  query,
  type ConformanceSession,
  type Scenario,
} from "./conformance-scenario"
import { CONFORMANCE_PEOPLE } from "./conformance-seed"

interface ByHand {
  readonly cookies?: readonly ParsedCookie[]
  /** Звідки запит; без нього — свій застосунок. */
  readonly site?: Readonly<Record<string, string>>
  readonly params?: EndpointParams
  readonly companyId?: string
  readonly body?: unknown
}

/** Запит повз клієнт набору: статус і cookie, які поставив сервер. */
async function byHand(
  session: ConformanceSession,
  endpoint: Endpoint,
  { cookies = [], site, params, companyId, body }: ByHand = {},
): Promise<{ status: number; cookies: ParsedCookie[] }> {
  const path = endpointPath(endpoint, params)
  const url = `${session.driver.baseUrl}${path}`
  const headers = new Headers(site ?? siteHeaders(url, session.appOrigin))
  const cookie = cookieHeader(cookies)
  if (cookie) headers.set("Cookie", cookie)
  if (companyId) headers.set(COMPANY_HEADER, companyId)
  if (body !== undefined) headers.set("Content-Type", "application/json")
  return reached(`${endpoint.method} ${path}`, async () => {
    const response = await fetch(url, {
      method: endpoint.method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    await response.body?.cancel()
    const jar = new CookieJar()
    jar.store(response.headers.getSetCookie())
    return { status: response.status, cookies: jar.all() }
  })
}

const loginBody = ({ driver }: ConformanceSession) => ({
  email: CONFORMANCE_PEOPLE.owner.email,
  password: driver.password,
})

/** Вхід власника: чинні cookie, з якими `GET /me` справді відповідає 200. */
async function signedInCookies(
  session: ConformanceSession,
): Promise<ParsedCookie[]> {
  const { status, cookies } = await byHand(session, AUTH_ENDPOINTS.login, {
    body: loginBody(session),
  })
  const profile = await byHand(session, AUTH_ENDPOINTS.me, { cookies })
  if (status >= 300 || !cookies.length || profile.status !== 200)
    throw new ConformanceFailure(
      `POST /auth/login: очікували cookie, з якою GET /me відповідає 200; вхід — ${String(status)}, cookie — ${String(cookies.length)}, GET /me — ${String(profile.status)}. Сесія не в cookie — назвіть сценарій у \`skip\``,
    )
  return cookies
}

/** Чого бракує cookie сесії за нормою. */
function missingAttributes(
  { attributes }: ParsedCookie,
  isHttps: boolean,
): string[] {
  const has = (...names: string[]) =>
    names.some((name) => attributes.includes(name))
  return [
    ...(has("httponly") ? [] : ["HttpOnly"]),
    ...(has("samesite=lax", "samesite=strict") ? [] : ["SameSite"]),
    // Локальний сервер без https позначки Secure може не ставити.
    ...(!isHttps || has("secure") ? [] : ["Secure"]),
  ]
}

const FOREIGN_ORIGIN = "https://foreign-site.example"
/** Чужий сайт, сусідній піддомен і браузер, що `Sec-Fetch-Site` не шле. */
const FOREIGN_SITES = [
  { Origin: FOREIGN_ORIGIN, "Sec-Fetch-Site": "cross-site" },
  { Origin: FOREIGN_ORIGIN, "Sec-Fetch-Site": "same-site" },
  { Origin: FOREIGN_ORIGIN },
] as const

const isRefusal = (status: number) => status >= 400 && status < 500

/** Чужий сайт не створює запису; повертає вади. */
async function foreignCreate(
  session: ConformanceSession,
  cookies: readonly ParsedCookie[],
  site: ByHand["site"],
): Promise<string[]> {
  const [probe] = session.driver.resources
  if (!probe) return []
  const bench = session.resource(probe)
  const { companyId } = await session.as("owner")
  const text = bench.mark()
  const { status } = await byHand(session, RESOURCE_ENDPOINTS.create, {
    cookies,
    site,
    params: { resource: probe.resource },
    companyId: companyId("north"),
    body: await bench.body(text),
  })
  const list = await bench.list(query({ q: text }))
  expectStatus(list, 200)
  expectRule(
    list,
    listOf(list).total === 0,
    `жодного запису з чужого сайту (${JSON.stringify(site)})`,
  )
  return isRefusal(status)
    ? []
    : [`POST /${probe.resource} ${JSON.stringify(site)} → ${String(status)}`]
}

export const COOKIE_SCENARIOS = [
  {
    id: "session.logout-revokes",
    title: "вихід гасить сесію на сервері: стара cookie більше не діє",
    norm: "ADR-0113",
    async run(session) {
      const cookies = await signedInCookies(session)
      await byHand(session, AUTH_ENDPOINTS.logout, { cookies })
      const { status } = await byHand(session, AUTH_ENDPOINTS.me, { cookies })
      if (status !== 401)
        throw new ConformanceFailure(
          `GET /me зі старою cookie після виходу: очікували 401, сервер відповів ${String(status)}`,
        )
    },
  },
  {
    id: "session.cookie",
    title: "cookie сесії — HttpOnly, SameSite=Lax чи Strict, на https — Secure",
    norm: "ADR-0113",
    async run(session) {
      const cookies = await signedInCookies(session)
      const isHttps = session.driver.baseUrl.startsWith("https:")
      const isWeak = (cookie: ParsedCookie) =>
        missingAttributes(cookie, isHttps).length > 0
      const statusWith = async (some: readonly ParsedCookie[]) =>
        (await byHand(session, AUTH_ENDPOINTS.me, { cookies: some })).status
      // Cookie балансувальника чи токена форми норма не обмежує: вада — лише та, від якої залежить сесія.
      const weak = cookies.filter(isWeak)
      const strong = cookies.filter((cookie) => !isWeak(cookie))
      if (
        weak.length &&
        ((await statusWith(strong)) !== 200 || (await statusWith(weak)) === 200)
      )
        throw new ConformanceFailure(
          `POST /auth/login: cookie сесії без потрібних атрибутів: ${weak
            // Значення cookie у звіт не потрапляє: лише назва.
            .map(
              (cookie) =>
                `${cookie.name} (${missingAttributes(cookie, isHttps).join(", ")})`,
            )
            .join("; ")}`,
        )
    },
  },
  {
    id: "session.cross-site",
    title: "вхід, вихід і зміна даних із чужого сайту — відмова без наслідків",
    norm: "ADR-0113",
    async run(session) {
      const cookies = await signedInCookies(session)
      const problems: string[] = []
      for (const site of FOREIGN_SITES) {
        problems.push(...(await foreignCreate(session, cookies, site)))
        const login = await byHand(session, AUTH_ENDPOINTS.login, {
          site,
          body: loginBody(session),
        })
        if (!isRefusal(login.status))
          problems.push(
            `POST /auth/login ${JSON.stringify(site)} → ${String(login.status)}`,
          )
        const logout = await byHand(session, AUTH_ENDPOINTS.logout, {
          cookies,
          site,
        })
        const profile = await byHand(session, AUTH_ENDPOINTS.me, { cookies })
        if (!isRefusal(logout.status) || profile.status !== 200)
          problems.push(
            `POST /auth/logout ${JSON.stringify(site)} → ${String(logout.status)}, далі GET /me → ${String(profile.status)}`,
          )
      }
      if (problems.length)
        throw new ConformanceFailure(
          `Із чужого сайту очікували відмову 4xx:\n${problems.join("\n")}`,
        )
    },
  },
] as const satisfies readonly Scenario[]
