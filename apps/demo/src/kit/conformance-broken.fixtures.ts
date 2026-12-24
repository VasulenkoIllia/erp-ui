import { COMPANY_HEADER } from "@/registry/lib/api"
import type { ScenarioId } from "@/registry/tools/conformance/conformance-groups"

/**
 * Вади сервера для перевірки самої перевірки (ADR-0126): кожна стоїть між «браузером» і моками й міняє запит чи
 * відповідь. Набори вад — у `conformance-broken.test.ts` і файлах `conformance-broken-*.fixtures.ts`.
 */
export interface Sent {
  readonly method: string
  readonly path: string
  readonly search: URLSearchParams
  readonly headers: Headers
  readonly body: Record<string, unknown>
}
export type Next = (change?: {
  search?: URLSearchParams
  headers?: Headers
  body?: Record<string, unknown>
}) => Promise<Response>
export type Breakage = (sent: Sent, next: Next) => Promise<Response>

/**
 * Вада сервера й частина тексту відмови, яка доводить, що сценарій упав саме на ній. `on` — ресурс, на якому її
 * видно; без нього — перший, для якого сценарій іде.
 */
export type Flaw = readonly [breakage: Breakage, says: string, on?: string]
/** Хоч одна вада на сценарій: порожній перелік не довів би нічого. */
export type Flaws = readonly [Flaw, ...Flaw[]]

export const LIST = "/notes"
export const isRecord = ({ path }: Sent) => path.startsWith(`${LIST}/`)
export const isList = ({ method, path }: Sent) =>
  method === "GET" && path === LIST

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status })
export const refusal = (status: number, code: string) =>
  json({ code, message: code }, status)

/** Відповідь з іншим тілом. */
export const withBody =
  (
    matches: (sent: Sent, response: Response) => boolean,
    change: (body: Record<string, unknown>) => Record<string, unknown>,
  ): Breakage =>
  async (sent, next) => {
    const response = await next()
    if (!matches(sent, response)) return response
    const body = (await response.json()) as Record<string, unknown>
    return new Response(JSON.stringify(change(body)), {
      status: response.status,
      headers: response.headers,
    })
  }

/** Відповідь зовсім інша, коли запит і відповідь підходять. */
export const instead =
  (
    matches: (sent: Sent, response: Response) => boolean,
    reply: () => Response,
  ): Breakage =>
  async (sent, next) => {
    const response = await next()
    return matches(sent, response) ? reply() : response
  }

export const withCompany =
  (from: string | null, to: string): Breakage =>
  ({ headers }, next) => {
    if (headers.get(COMPANY_HEADER) !== from) return next()
    const changed = new Headers(headers)
    changed.set(COMPANY_HEADER, to)
    return next({ headers: changed })
  }

/** Сценарії про cookie моки не відтворюють: їх перевіряє conformance-cookies.test.ts. */
export type MockScenarioId = Exclude<
  ScenarioId,
  "session.logout-revokes" | "session.cookie" | "session.cross-site"
>
