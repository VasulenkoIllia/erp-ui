/**
 * Токен API й інша програма, що з ним приходить (ADR-0012, ADR-0127): без cookie й без заголовків браузера. Сценарії —
 * `conformance-tokens`.
 */
import { ACCOUNT_ENDPOINTS, type ApiTokens } from "@/lib/account"
import { RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"

import {
  ConformanceClient,
  ConformanceSkip,
  expectRule,
  expectSaved,
  expectStatus,
  type Reply,
  type SendOptions,
} from "./conformance-http"
import {
  uniqueMark,
  type ConformanceSession,
  type ResourceBench,
} from "./conformance-scenario"
import {
  askTeam,
  changeTeam,
  withCleanup,
  type TeamCall,
} from "./conformance-team"

const { apiTokens, createApiToken, revokeApiToken } = ACCOUNT_ENDPOINTS
export const TOKEN_ADDRESSES = [
  apiTokens,
  createApiToken,
  revokeApiToken,
] as const
const TOKEN_DAYS = 30

export interface CreatedToken {
  readonly token: string
  readonly item: { readonly id: string }
}

export async function tokensOf(session: ConformanceSession, call?: TeamCall) {
  const reply = await askTeam(session, apiTokens, call)
  expectStatus(reply, 200)
  return { reply, ...(reply.body as ApiTokens) }
}

/** Права, які «Власник» може дати токену. Порожньо — вада, а не пропуск: адреси токенів проект назвав своїми. */
export async function scopesOf(session: ConformanceSession) {
  const { reply, scopes } = await tokensOf(session)
  expectRule(reply, scopes.length > 0, "права, які «Власник» дає токену")
  return scopes
}

export const tokenBody = (scope: string) => ({
  name: uniqueMark(),
  scopes: [scope],
  expiresInDays: TOKEN_DAYS,
})

export const createToken = (
  session: ConformanceSession,
  scope: string,
  call?: TeamCall,
) =>
  changeTeam(session, createApiToken, {
    ...call,
    body: tokenBody(scope),
  })

export const revokeToken = async (
  session: ConformanceSession,
  id: string,
  call?: TeamCall,
) => {
  expectStatus(
    await changeTeam(session, revokeApiToken, {
      ...call,
      params: { id },
    }),
    204,
  )
}

/** Сервер мав відмовити; токен, який він із вади видав, відкликаємо. */
export const expectRefused = (
  session: ConformanceSession,
  reply: Reply,
  check: () => void,
  call?: TeamCall,
) =>
  withCleanup(session, check, async () => {
    if (reply.status < 400)
      await revokeToken(session, (reply.body as CreatedToken).item.id, call)
  })

/** Перший ресурс драйвера, на перегляд якого сервер дає токен. */
export async function readableByToken(
  session: ConformanceSession,
): Promise<{ bench: ResourceBench; scope: string }> {
  const scopes = await scopesOf(session)
  const known = new Set(scopes.map(({ id }) => id))
  const probe = session.driver.resources.find(({ resource }) =>
    known.has(`${resource}:read`),
  )
  if (!probe)
    throw new ConformanceSkip(
      "права `<ресурс>:read` жодного ресурсу драйвера токен отримати не може",
    )
  return { bench: session.resource(probe), scope: `${probe.resource}:read` }
}

/** Токен на перегляд, з яким звертається програма; наприкінці його відкликано. */
export async function withToken(
  session: ConformanceSession,
  scope: string,
  call: TeamCall,
  run: (program: ConformanceClient) => Promise<void>,
  /** Сервер, що видаляє токени заблокованої людини, цього наприкінці вже не має. */
  mayVanish = false,
): Promise<ConformanceClient> {
  const reply = await createToken(session, scope, call)
  expectSaved(reply)
  const { token, item } = reply.body as CreatedToken
  const program = programWith(session, token)
  await withCleanup(
    session,
    () => run(program),
    async () => {
      const { tokens } = await tokensOf(session, call)
      const isListed = tokens.some(({ id }) => id === item.id)
      if (isListed || !mayVanish) await revokeToken(session, item.id, call)
    },
  )
  return program
}

/** Інша програма: лише токен, без cookie, `Origin` і компанії за замовчуванням; свій шлях до сервера — `open`. */
export function programWith(
  { driver, calls }: ConformanceSession,
  token: string,
): ConformanceClient {
  const send = driver.open?.() ?? fetch
  return new ConformanceClient(
    driver.baseUrl,
    (url, init = {}) => {
      const headers = new Headers(init.headers)
      headers.set("Authorization", `Bearer ${token}`)
      return send(url, { ...init, headers })
    },
    calls,
  )
}

export const readOne = (
  program: ConformanceClient,
  { probe: { resource, schema, cardSchema = schema } }: ResourceBench,
  id: string,
  options: Pick<SendOptions, "companyId" | "headers"> = {},
) =>
  program.send(RESOURCE_ENDPOINTS.one, {
    ...options,
    params: { resource, id },
    record: cardSchema,
  })

export const createBy = async (
  program: ConformanceClient,
  bench: ResourceBench,
) =>
  program.send(RESOURCE_ENDPOINTS.create, {
    params: { resource: bench.probe.resource },
    body: await bench.body(bench.mark()),
  })

/** Дії над записом, на які токен лише на перегляд права не має; тіло порожнє — запису вони не змінять. */
export async function changesBy(
  program: ConformanceClient,
  { probe }: ResourceBench,
  id: string,
): Promise<Reply[]> {
  const { resource, permanent, unchangeable, bulk = [], document } = probe
  const params = { resource, id }
  const { update, remove, transition } = RESOURCE_ENDPOINTS
  const body = {}
  const replies: Reply[] = []
  if (!unchangeable) replies.push(await program.send(update, { params, body }))
  if (!permanent) replies.push(await program.send(remove, { params }))
  for (const action of bulk)
    replies.push(
      await program.send(RESOURCE_ENDPOINTS.bulk, {
        params: { resource, action },
        body: { ids: [id] },
      }),
    )
  for (const { id: action } of document?.transitions.slice(0, 1) ?? [])
    replies.push(
      await program.send(transition, { params: { ...params, action }, body }),
    )
  return replies
}
