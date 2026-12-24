import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { afterEach, describe, expect, it, vi } from "vitest"
import { z } from "zod"

import { COOKIE_SCENARIOS } from "@/registry/tools/conformance/conformance-cookies"
import {
  createCookieFetch,
  type ConformanceDriver,
  type ResourceProbe,
} from "@/registry/tools/conformance/conformance-driver"
import { ConformanceFailure } from "@/registry/tools/conformance/conformance-http"
import { ConformanceSession } from "@/registry/tools/conformance/conformance-scenario"
import {
  CONFORMANCE_COMPANIES,
  CONFORMANCE_PEOPLE,
} from "@/registry/tools/conformance/conformance-seed"

/**
 * Сценарії про cookie (ADR-0113, ADR-0126) — на маленькому справжньому сервері HTTP: моки тримають сесію в
 * браузері й цих правил не відтворюють.
 */
interface Behaviour {
  /** Рядки `Set-Cookie` входу; `<sid>` — номер сесії. */
  readonly loginCookies?: readonly string[]
  readonly revokes?: boolean
  /** Де сервер перевіряє, звідки запит. */
  readonly checksSite?: "everywhere" | "auth" | "nowhere"
  /** Чи вважає сервер чужим запит без `Sec-Fetch-Site`. */
  readonly checksOrigin?: boolean
  /** Адреса застосунку на іншому порту. */
  readonly appOrigin?: string
}

let server: Server | undefined
afterEach(() => {
  vi.unstubAllGlobals()
  server?.close()
  server = undefined
})

const { owner } = CONFORMANCE_PEOPLE
const PROFILE = {
  id: "1",
  name: owner.name,
  email: owner.email,
  roles: ["owner"],
  permissions: ["*"],
  companies: Object.values(CONFORMANCE_COMPANIES).map(({ key, name }) => ({
    id: key,
    name,
  })),
  companyId: "north",
  factors: [],
}

const notes: ResourceProbe = {
  resource: "notes",
  schema: z.object({ id: z.string(), version: z.number(), title: z.string() }),
  textField: "title",
  create: (title) => ({ title }),
}

const readBody = async (request: AsyncIterable<Buffer>): Promise<string> => {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(chunk)
  return Buffer.concat(chunks).toString("utf8")
}

async function start({
  loginCookies = ["sid=<sid>; Path=/; HttpOnly; SameSite=Lax"],
  revokes = true,
  checksSite = "everywhere",
  checksOrigin = true,
  appOrigin,
}: Behaviour = {}): Promise<string> {
  const sessions = new Set<string>()
  const titles: string[] = []
  let ownOrigin = ""
  const started = createServer((request, response) => {
    const url = new URL(request.url ?? "/", ownOrigin)
    const path = url.pathname.replace("/api/v1", "")
    const sid =
      /(?:^|; )sid=(\w+)/.exec(request.headers.cookie ?? "")?.[1] ?? ""
    const reply = (
      status: number,
      body?: unknown,
      cookies: readonly string[] = [],
    ) => {
      response.writeHead(status, {
        "Content-Type": "application/json",
        ...(cookies.length ? { "Set-Cookie": [...cookies] } : {}),
      })
      response.end(body === undefined ? undefined : JSON.stringify(body))
    }
    const site = request.headers["sec-fetch-site"]
    const isOwnOrigin =
      request.headers.origin === (appOrigin ?? ownOrigin) ||
      (!checksOrigin && !site)
    const isChecked =
      checksSite === "everywhere" ||
      (checksSite === "auth" && path.startsWith("/auth/"))
    const answer = async () => {
      const body = await readBody(request)
      if (isChecked && request.method !== "GET" && !isOwnOrigin)
        reply(403, { code: "forbidden", message: "Foreign site" })
      else if (path === "/auth/login") {
        const id = crypto.randomUUID().replaceAll("-", "")
        sessions.add(id)
        reply(
          200,
          { status: "authenticated" },
          loginCookies.map((line) => line.replace("<sid>", id)),
        )
      } else if (path === "/auth/logout") {
        if (revokes) sessions.delete(sid)
        reply(204, undefined, ["sid=; Path=/; Max-Age=0"])
      } else if (!sessions.has(sid))
        reply(401, { code: "unauthenticated", message: "Not signed in" })
      else if (path === "/notes" && request.method === "POST") {
        const { title } = JSON.parse(body) as { title: string }
        titles.push(title)
        reply(201, { id: title, version: 1, title })
      } else if (path === "/notes") {
        const data = titles
          .filter((title) => title.includes(url.searchParams.get("q") ?? ""))
          .map((title) => ({ id: title, version: 1, title }))
        reply(200, { data, total: data.length })
      } else reply(200, PROFILE)
    }
    void answer()
  })
  server = started
  await new Promise<void>((resolve) => {
    started.listen(0, "127.0.0.1", resolve)
  })
  const { port } = started.address() as AddressInfo
  ownOrigin = `http://127.0.0.1:${String(port)}`
  return `${ownOrigin}/api/v1`
}

const run = async (
  id: string,
  behaviour?: Behaviour,
  driver?: Partial<ConformanceDriver>,
) => {
  const scenario = COOKIE_SCENARIOS.find((item) => item.id === id)
  if (!scenario) throw new Error(`No scenario ${id}`)
  await scenario.run(
    new ConformanceSession({
      baseUrl: await start(behaviour),
      password: "cookie-password",
      resources: [notes],
      ...driver,
    }),
  )
}

const BALANCER = "lb=1; Path=/"

describe("сценарії про cookie", () => {
  it.each(COOKIE_SCENARIOS.map(({ id }) => id))(
    "%s: сервер за нормою проходить",
    async (id) => {
      await expect(run(id)).resolves.toBeUndefined()
      // Cookie балансувальника й прибирання старої норма не обмежує.
      const loginCookies = [
        "sid=; Path=/; Max-Age=0",
        BALANCER,
        "sid=<sid>; Path=/; HttpOnly; SameSite=Strict",
      ]
      await expect(run(id, { loginCookies })).resolves.toBeUndefined()
    },
  )

  it.each<[string, string, Behaviour]>([
    ["session.logout-revokes", "після виходу", { revokes: false }],
    [
      "session.cookie",
      "sid (HttpOnly)",
      { loginCookies: ["sid=<sid>; Path=/; SameSite=Lax"] },
    ],
    [
      "session.cookie",
      "sid (SameSite)",
      { loginCookies: [BALANCER, "sid=<sid>; Path=/; HttpOnly"] },
    ],
    ["session.cross-site", "жодного запису", { checksSite: "nowhere" }],
    // Захист лише на вході й виході: дані лишаються відкритими.
    ["session.cross-site", "жодного запису", { checksSite: "auth" }],
    // Браузер без Sec-Fetch-Site: сервер мав подивитися на Origin.
    ["session.cross-site", "жодного запису", { checksOrigin: false }],
    ["session.cookie", "GET /me — 401", { loginCookies: [BALANCER] }],
  ])("%s ловить ваду: %s", async (id, says, behaviour) => {
    const failure: unknown = await run(id, behaviour).catch(
      (error: unknown) => error,
    )
    expect(failure).toBeInstanceOf(ConformanceFailure)
    expect(String(failure)).toContain(says)
  })

  it.each([
    ["HttpOnly; SameSite=Lax; Secure", undefined],
    ["HttpOnly; SameSite=Lax", "sid (Secure)"],
  ])("на https cookie має Secure: %s", async (attributes, says) => {
    vi.stubGlobal("fetch", (_url: string, { headers }: RequestInit) => {
      const isSignedIn = new Headers(headers).get("Cookie") === "sid=1"
      const isLogin = new Headers(headers).has("Content-Type")
      return Promise.resolve(
        new Response("{}", {
          status: isLogin || isSignedIn ? 200 : 401,
          headers: isLogin
            ? { "Set-Cookie": `sid=1; Path=/; ${attributes}` }
            : {},
        }),
      )
    })
    const checked = run("session.cookie", undefined, {
      baseUrl: "https://erp.example/api/v1",
    })
    if (says) await expect(checked).rejects.toThrow(says)
    else await expect(checked).resolves.toBeUndefined()
  })

  it("застосунок на іншій адресі: сервер чекає її в Origin", async () => {
    const appOrigin = "http://127.0.0.1:5173"
    for (const { id } of COOKIE_SCENARIOS)
      await expect(
        run(id, { appOrigin }, { appOrigin }),
      ).resolves.toBeUndefined()
  })
})

describe("createCookieFetch", () => {
  it("тримає cookie між запитами й забуває прибрану", async () => {
    const baseUrl = await start()
    const browser = createCookieFetch(new URL(baseUrl).origin)
    const status = async (path: string, method = "GET") =>
      (await browser(`${baseUrl}${path}`, { method })).status
    expect(await status("/me")).toBe(401)
    expect(await status("/auth/login", "POST")).toBe(200)
    expect(await status("/me")).toBe(200)
    expect(await status("/auth/logout", "POST")).toBe(204)
    expect(await status("/me")).toBe(401)
  })
})
