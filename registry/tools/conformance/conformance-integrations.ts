/**
 * Вебхуки й токени API (ADR-0012, ADR-0013, ADR-0036): підписка й токен однієї компанії для іншої не існують, хоч би
 * та сама людина керувала обома; чужого токена не видно й у своїй. Секрет сервер показує раз.
 */
import { ACCOUNT_ENDPOINTS, type ApiTokens } from "@/lib/account"
import { FIELD_ERROR_CODES } from "@/lib/api-errors"
import { AUTH_ENDPOINTS, type Me } from "@/lib/auth-core"
import {
  WEBHOOK_ENDPOINTS,
  type WebhookCreated,
  type WebhookDeliveriesPage,
  type WebhookDelivery,
  type Webhooks,
} from "@/lib/webhooks"

import {
  ConformanceFailure,
  ConformanceSkip,
  expectError,
  expectFieldError,
  expectRule,
  expectSaved,
  expectStatus,
  type Reply,
} from "./conformance-http"
import {
  uniqueMark,
  type ConformanceSession,
  type Scenario,
} from "./conformance-scenario"
import {
  askTeam,
  changeTeam,
  withCleanup,
  type TeamCall,
} from "./conformance-team"

const south = { company: "south" } as const
const viewer = { person: "viewer" } as const
/** Скільки чекати доставки: справжній сервер шле її з черги. */
const DELIVERY_TIMEOUT_MS = 20_000
const POLL_MS = 500

async function webhooksOf(session: ConformanceSession, call?: TeamCall) {
  const reply = await askTeam(session, WEBHOOK_ENDPOINTS.list, call)
  expectStatus(reply, 200)
  return { reply, ...(reply.body as Webhooks) }
}

/** Секрет у списку прочитав би кожен, хто має право на перегляд. Відмова — без тіла: воно й містить секрет. */
function expectNoSecret({ address, body }: Reply, secret: string): void {
  if (JSON.stringify(body).includes(secret))
    throw new ConformanceFailure(
      `${address}: очікували відповідь без секрету — його показують один раз, після створення`,
    )
}

const removeWebhook = async (session: ConformanceSession, id: string) => {
  const params = { id }
  expectStatus(
    await changeTeam(session, WEBHOOK_ENDPOINTS.remove, { params }),
    204,
  )
}

/** Підписка «Північ» на час сценарію. */
async function withWebhook(
  session: ConformanceSession,
  events: readonly string[],
  run: (created: WebhookCreated) => Promise<void>,
): Promise<void> {
  const { webhookUrl } = session.driver
  const invented = `https://hooks.erp-ui.example/${encodeURIComponent(uniqueMark())}`
  const reply = await changeTeam(session, WEBHOOK_ENDPOINTS.create, {
    body: { url: webhookUrl ?? invented, events, active: true },
  })
  const { fieldErrors = {} } = reply.body as { fieldErrors?: object }
  if (!webhookUrl && reply.status === 422 && "url" in fieldErrors)
    throw new ConformanceSkip(
      "вигаданої адреси вебхука сервер не прийняв: задайте `webhookUrl` тестового приймача",
    )
  expectSaved(reply)
  const created = reply.body as WebhookCreated
  await withCleanup(
    session,
    () => run(created),
    () => removeWebhook(session, created.webhook.id),
  )
}

interface SentRecord {
  readonly id: string
  /** Унікальний текст запису. */
  readonly text: string
}

/**
 * Чи про цей запис доставка. Що саме лежить у `data` конверта (ADR-0013), вирішує сервер: сам запис чи лише його
 * `id`. Підрядком `id` не шукаємо: короткий («12») трапиться й у часі події.
 */
function isAbout({ request }: WebhookDelivery, { id, text }: SentRecord) {
  if (request.body.includes(text)) return true
  try {
    const { data } = JSON.parse(request.body) as { data?: { id?: unknown } }
    return data?.id === id
  } catch {
    return false
  }
}

/** Підписка з адресою без TLS: прийняту з вади видаляємо, інакше сервер далі слав би на неї події. */
async function expectInsecureRefused(
  session: ConformanceSession,
  events: readonly string[],
): Promise<void> {
  const reply = await changeTeam(session, WEBHOOK_ENDPOINTS.create, {
    body: { url: "http://hooks.erp-ui.example/", events, active: true },
  })
  await withCleanup(
    session,
    () => Promise.resolve(expectFieldError(reply, "url", "insecure")),
    async () => {
      if (reply.status < 400)
        await removeWebhook(session, (reply.body as WebhookCreated).webhook.id)
    },
  )
}

/** Доставка підписки про цей запис; черга сервера має час її надіслати. */
async function deliveriesWith(
  session: ConformanceSession,
  id: string,
  record: SentRecord,
) {
  const deadline = Date.now() + DELIVERY_TIMEOUT_MS
  for (;;) {
    const reply = await askTeam(session, WEBHOOK_ENDPOINTS.deliveries, {
      params: { id },
    })
    expectStatus(reply, 200)
    const { data } = reply.body as WebhookDeliveriesPage
    if (data.some((delivery) => isAbout(delivery, record)))
      return { reply, data }
    expectRule(
      reply,
      Date.now() < deadline,
      `доставку про запис ${record.id} за ${String(DELIVERY_TIMEOUT_MS / 1_000)} с`,
    )
    await new Promise((resolve) => setTimeout(resolve, POLL_MS))
  }
}

const TOKEN_ADDRESSES = [
  ACCOUNT_ENDPOINTS.apiTokens,
  ACCOUNT_ENDPOINTS.createApiToken,
  ACCOUNT_ENDPOINTS.revokeApiToken,
] as const
const TOKEN_DAYS = 30

interface CreatedToken {
  readonly token: string
  readonly item: { readonly id: string }
}

async function tokensOf(session: ConformanceSession, call?: TeamCall) {
  const reply = await askTeam(session, ACCOUNT_ENDPOINTS.apiTokens, call)
  expectStatus(reply, 200)
  return { reply, ...(reply.body as ApiTokens) }
}

const createToken = (
  session: ConformanceSession,
  scope: string,
  call?: TeamCall,
) =>
  changeTeam(session, ACCOUNT_ENDPOINTS.createApiToken, {
    ...call,
    body: { name: uniqueMark(), scopes: [scope], expiresInDays: TOKEN_DAYS },
  })

const revokeToken = async (
  session: ConformanceSession,
  id: string,
  call?: TeamCall,
) => {
  expectStatus(
    await changeTeam(session, ACCOUNT_ENDPOINTS.revokeApiToken, {
      ...call,
      params: { id },
    }),
    204,
  )
}

export const INTEGRATION_SCENARIOS = [
  {
    id: "webhooks.company",
    title: "підписка іншої компанії — як невідома: у списку немає, дії — 404",
    norm: "ADR-0036",
    needs: Object.values(WEBHOOK_ENDPOINTS),
    async run(session) {
      const { events } = await webhooksOf(session)
      const [event] = events
      if (!event) throw new ConformanceSkip("подій для підписки сервер не має")
      expectError(
        await askTeam(session, WEBHOOK_ENDPOINTS.list, viewer),
        "forbidden",
      )
      await expectInsecureRefused(session, [event.id])
      await withWebhook(session, [event.id], async ({ webhook, secret }) => {
        const { id } = webhook
        const inNorth = await webhooksOf(session)
        expectRule(
          inNorth.reply,
          inNorth.webhooks.some((item) => item.id === id),
          `підписку ${id} у своїй компанії`,
        )
        expectNoSecret(inNorth.reply, secret)
        const inSouth = await webhooksOf(session, south)
        expectRule(
          inSouth.reply,
          !inSouth.webhooks.some((item) => item.id === id),
          `жодної підписки з ${id} в іншій компанії`,
        )
        const tested = await askTeam(session, WEBHOOK_ENDPOINTS.test, {
          params: { id },
        })
        expectSaved(tested)
        const { id: deliveryId } = tested.body as WebhookDelivery
        for (const [endpoint, target] of [
          [WEBHOOK_ENDPOINTS.update, id],
          [WEBHOOK_ENDPOINTS.rotateSecret, id],
          [WEBHOOK_ENDPOINTS.test, id],
          [WEBHOOK_ENDPOINTS.deliveries, id],
          // Повтор віддав би тіло доставки, а в ньому — запис іншої компанії.
          [WEBHOOK_ENDPOINTS.redeliver, deliveryId],
          [WEBHOOK_ENDPOINTS.remove, id],
        ] as const)
          expectError(
            await askTeam(session, endpoint, {
              ...south,
              params: { id: target },
              ...("request" in endpoint ? { body: { active: false } } : {}),
            }),
            "not_found",
          )
      })
    },
  },
  {
    id: "webhooks.events",
    title: "підписка отримує події записів своєї компанії, а не іншої",
    norm: "ADR-0036",
    needs: Object.values(WEBHOOK_ENDPOINTS),
    async run(session) {
      const { events } = await webhooksOf(session)
      const known = new Set(events.map(({ id }) => id))
      const probe = session.driver.resources.find(({ resource }) =>
        known.has(`${resource}.created`),
      )
      if (!probe)
        throw new ConformanceSkip(
          "події `<ресурс>.created` жодного ресурсу драйвера сервер не має",
        )
      const bench = session.resource(probe)
      const topic = `${probe.resource}.created`
      await withWebhook(session, [topic], async ({ webhook: { id } }) => {
        const created = async (company: "north" | "south") => {
          const text = bench.mark()
          return { ...(await bench.created(text, {}, { company })), text }
        }
        // Черга могла пустити свою доставку вперед: чужу шукаємо, коли дійшла й друга своя, створена вже після неї.
        const foreign = await created("south")
        await deliveriesWith(session, id, await created("north"))
        const { reply, data } = await deliveriesWith(
          session,
          id,
          await created("north"),
        )
        expectRule(
          reply,
          !data.some((delivery) => isAbout(delivery, foreign)),
          `жодної доставки про запис ${foreign.id} іншої компанії`,
        )
      })
    },
  },
  {
    id: "tokens.scopes",
    title:
      "прав понад свої в компанії запиту токен не має: їх немає в переліку, а запит на них — 422",
    norm: "ADR-0036",
    needs: TOKEN_ADDRESSES,
    async run(session) {
      const { scopes } = await tokensOf(session)
      const profile = await askTeam(session, AUTH_ENDPOINTS.me, viewer)
      expectStatus(profile, 200)
      const own = new Set((profile.body as Me).permissions)
      const beyond = scopes.find(({ id }) => !own.has(id))
      if (!beyond)
        throw new ConformanceSkip(
          "прав для токенів, яких немає в «Глядача», сервер не має",
        )
      // У «Південь» «Глядач» може все: перелік за типовою компанією чи за всіма разом видасть зайве.
      const limited = await tokensOf(session, viewer)
      expectRule(
        limited.reply,
        limited.scopes.every(({ id }) => own.has(id)),
        "у переліку «Глядача» лише права, які він має в цій компанії",
      )
      const reply = await createToken(session, beyond.id, viewer)
      const { invalid } = FIELD_ERROR_CODES
      await withCleanup(
        session,
        () => Promise.resolve(expectFieldError(reply, "scopes", invalid)),
        async () => {
          if (reply.status >= 400) return
          const { item } = reply.body as CreatedToken
          await revokeToken(session, item.id, viewer)
        },
      )
    },
  },
  {
    id: "tokens.company",
    title:
      "токен API — свій і своєї компанії: іншій людині й іншій компанії його не видно й не відкликати",
    norm: "ADR-0036",
    needs: TOKEN_ADDRESSES,
    async run(session) {
      const [scope] = (await tokensOf(session)).scopes
      if (!scope) throw new ConformanceSkip("прав для токенів сервер не має")
      const { companyId } = await session.as("owner")
      const outsider = {
        person: "stranger",
        companyId: companyId("north"),
      } as const
      expectError(await createToken(session, scope.id, outsider), "forbidden")
      const reply = await createToken(session, scope.id)
      expectSaved(reply)
      const { token, item } = reply.body as CreatedToken
      const isListed = ({ tokens }: ApiTokens) =>
        tokens.some(({ id }) => id === item.id)
      await withCleanup(
        session,
        async () => {
          const own = await tokensOf(session)
          expectRule(own.reply, isListed(own), `токен ${item.id} у списку`)
          expectNoSecret(own.reply, token)
          for (const [call, whose] of [
            [south, "в іншій компанії"],
            [viewer, "в іншої людини"],
          ] as const) {
            const other = await tokensOf(session, call)
            expectRule(
              other.reply,
              !isListed(other),
              `жодного токена ${item.id} ${whose}`,
            )
            expectError(
              await askTeam(session, ACCOUNT_ENDPOINTS.revokeApiToken, {
                ...call,
                params: { id: item.id },
              }),
              "not_found",
            )
          }
        },
        () => revokeToken(session, item.id),
      )
    },
  },
] as const satisfies readonly Scenario[]
