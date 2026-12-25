/**
 * Моки кіта як справжній сервер HTTP: сесія в cookie, відмова чужому сайту, скринька тестової пошти. На ньому
 * тестовий проект CI ганяє набір перевірки бекенду (`scripts/consumer-smoke-conformance.mjs`).
 *
 * Сервер друкує один рядок JSON `{ url, password }`, коли готовий. Стан моків спільний для всіх запитів, тож вони
 * йдуть по одному: на час запиту в сховище стає сесія того, хто його надіслав.
 */
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"
import path from "node:path"

import { getResponse } from "msw"
import { createServer as createVite } from "vite"

const SESSION_KEY = "erp-ui:mock-session"
const API_PATH = "/api/v1"
const MAILBOX_PATH = "/test-mail/invite"
/** Поштовий сервер відмовив: повідомлення стрічки стає «Не надіслано». */
const BOUNCE_PATH = "/test-mail/bounce"
const FIXTURES = "/src/conformance/conformance.fixtures.ts"

const stored = new Map()
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, String(value)),
    removeItem: (key) => stored.delete(key),
  },
})

const vite = await createVite({
  configFile: false,
  logLevel: "error",
  appType: "custom",
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true },
  resolve: { alias: { "@": path.resolve("src") } },
})
const {
  CONFORMANCE_BASE,
  conformanceHandlers,
  mockConformanceOptions,
  seedConformanceRoles,
} = await vite.ssrLoadModule(FIXTURES)
const handlers = conformanceHandlers()
seedConformanceRoles()

/** Сесії за cookie: значення — запис сесії моків. */
const sessions = new Map()
const sessionId = (record) => (record ? JSON.parse(record).id : undefined)

let queue = Promise.resolve()
function inTurn(task) {
  const result = queue.then(task)
  queue = result.catch(() => undefined)
  return result
}

const refusal = (status, code) =>
  Response.json({ code, message: code }, { status })

/**
 * Зміна даних не зі свого застосунку (ADR-0113): `Sec-Fetch-Site`, а без нього — `Origin`. Запит із токеном API
 * cookie не читає (моки: `erp_…`), тож чужий сайт ним не скористається; решта `Bearer` — ні, бо діє сесія.
 */
function isForeign({ method, headers }, origin) {
  if (method === "GET" || headers.authorization?.startsWith("Bearer erp_"))
    return false
  const site = headers["sec-fetch-site"]
  return (
    (site !== undefined && site !== "same-origin") || headers.origin !== origin
  )
}

/** Запит до моків із сесією цієї cookie; відповідь — з новою cookie, коли сесія почалась чи скінчилась. */
async function answerFromMocks(request, target, body) {
  const [, sid = ""] =
    /(?:^|; )sid=([\w-]+)/.exec(request.headers.cookie ?? "") ?? []
  const before = sessions.get(sid)
  if (before) localStorage.setItem(SESSION_KEY, before)
  else localStorage.removeItem(SESSION_KEY)
  const headers = new Headers()
  for (const [name, value] of Object.entries(request.headers))
    if (name !== "cookie" && typeof value === "string") headers.set(name, value)
  const response =
    (await getResponse(
      handlers,
      new Request(target, {
        method: request.method,
        headers,
        ...(body.length ? { body } : {}),
      }),
    )) ?? refusal(404, "not_found")

  const after = localStorage.getItem(SESSION_KEY)
  const cookies = []
  // Крок входу `id` ще не має: два гості без cookie не мають ділити одну сесію.
  if (before && after && sessionId(after) === sessionId(before))
    sessions.set(sid, after)
  else {
    sessions.delete(sid)
    if (after) {
      const next = randomUUID()
      sessions.set(next, after)
      cookies.push(`sid=${next}; Path=/; HttpOnly; SameSite=Lax`)
    } else if (sid) cookies.push("sid=; Path=/; Max-Age=0; HttpOnly")
  }
  return { response, cookies }
}

async function readBody(request) {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  return Buffer.concat(chunks)
}

// Батьківський процес зупинили разом з CI: сервер не лишається слухати порт.
process.stdin.on("end", () => process.exit()).resume()

let origin = ""

async function handle(request) {
  const url = new URL(request.url ?? "/", origin)
  const body = await readBody(request)
  if (url.pathname === MAILBOX_PATH) {
    const email = url.searchParams.get("to") ?? ""
    return {
      response: new Response(await mockConformanceOptions.inviteToken(email)),
    }
  }
  if (url.pathname === BOUNCE_PATH) {
    const message = JSON.parse(body.toString("utf8"))
    await inTurn(() => mockConformanceOptions.failMessage(message))
    return { response: new Response(null, { status: 204 }) }
  }
  if (isForeign(request, origin)) return { response: refusal(403, "forbidden") }
  const target = `${CONFORMANCE_BASE}${url.pathname.slice(API_PATH.length)}${url.search}`
  return inTurn(() => answerFromMocks(request, target, body))
}

const server = createServer((request, reply) => {
  handle(request)
    .then(async ({ response, cookies = [] }) => {
      const content = Buffer.from(await response.arrayBuffer())
      reply.writeHead(response.status, {
        ...Object.fromEntries(response.headers),
        ...(cookies.length ? { "Set-Cookie": cookies } : {}),
      })
      reply.end(content)
    })
    .catch((error) => {
      console.error(error)
      reply.writeHead(500, { "Content-Type": "application/json" })
      reply.end(JSON.stringify({ code: "server", message: String(error) }))
    })
})
server.listen(0, "127.0.0.1", () => {
  origin = `http://127.0.0.1:${String(server.address().port)}`
  const { password } = mockConformanceOptions
  console.log(JSON.stringify({ url: `${origin}${API_PATH}`, password }))
})
