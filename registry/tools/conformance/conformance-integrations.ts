/**
 * Вебхуки (ADR-0013, ADR-0036, ADR-0113): підписка однієї компанії для іншої не існує, хоч би та сама людина керувала
 * обома, а адреса веде лише назовні. Секрет сервер показує раз.
 */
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
  missingReauth,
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

/** Секрет чи токен у списку прочитав би кожен, хто має право на перегляд. Відмова — без тіла: воно й містить секрет. */
export function expectNoSecret({ address, body }: Reply, secret: string): void {
  if (JSON.stringify(body).includes(secret))
    throw new ConformanceFailure(
      `${address}: очікували відповідь без секрету — його показують один раз, після створення`,
    )
}

/** Куди сервер не має слати: метадані хмари, приватні мережі, він сам. */
const INTERNAL_HOSTS = [
  "169.254.169.254",
  "10.0.0.1",
  "[fd00::1]",
  "127.0.0.1",
  "localhost",
]

/** Подій немає — вада, а не пропуск: адреси вебхуків проект назвав своїми. */
async function firstEvent(session: ConformanceSession): Promise<string> {
  const { reply, events } = await webhooksOf(session)
  const [event] = events
  expectRule(reply, event !== undefined, "події, на які можна підписатись")
  return event?.id ?? ""
}

const testUrl = ({ driver }: ConformanceSession) =>
  driver.webhookUrl ??
  `https://hooks.erp-ui.example/${encodeURIComponent(uniqueMark())}`

const removeWebhook = async (session: ConformanceSession, id: string) => {
  const params = { id }
  expectStatus(
    await changeTeam(session, WEBHOOK_ENDPOINTS.remove, { params }),
    204,
  )
}

/** Прийняту з вади підписку видаляємо, інакше сервер далі слав би туди події. */
async function removeAccepted(session: ConformanceSession, reply: Reply) {
  if (reply.status < 400)
    await removeWebhook(session, (reply.body as WebhookCreated).webhook.id)
}

/** Підписка «Північ» на час сценарію. */
async function withWebhook(
  session: ConformanceSession,
  events: readonly string[],
  run: (created: WebhookCreated) => Promise<void>,
): Promise<void> {
  const reply = await changeTeam(session, WEBHOOK_ENDPOINTS.create, {
    body: { url: testUrl(session), events, active: true },
  })
  const { fieldErrors = {} } = reply.body as { fieldErrors?: object }
  if (
    !session.driver.webhookUrl &&
    reply.status === 422 &&
    "url" in fieldErrors
  )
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

/** Адреса, якої сервер не має прийняти. */
async function expectAddressRefused(
  session: ConformanceSession,
  events: readonly string[],
  url: string,
  code: string,
): Promise<void> {
  const reply = await changeTeam(session, WEBHOOK_ENDPOINTS.create, {
    body: { url, events, active: true },
  })
  await withCleanup(
    session,
    () => Promise.resolve(expectFieldError(reply, "url", code)),
    () => removeAccepted(session, reply),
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

export const INTEGRATION_SCENARIOS = [
  {
    id: "webhooks.address",
    title:
      "адреса вебхука — лише https і лише назовні: внутрішня мережа й метадані хмари — 422",
    norm: "RIGHTS-13.7",
    needs: Object.values(WEBHOOK_ENDPOINTS),
    async run(session) {
      const events = [await firstEvent(session)]
      const insecure = "http://hooks.erp-ui.example/"
      await expectAddressRefused(session, events, insecure, "insecure")
      for (const host of INTERNAL_HOSTS)
        await expectAddressRefused(
          session,
          events,
          `https://${host}/hook`,
          "internal",
        )
    },
  },
  {
    id: "webhooks.address-change",
    title: "наявну підписку на внутрішню адресу теж не переведеш: 422",
    norm: "RIGHTS-13.7",
    needs: Object.values(WEBHOOK_ENDPOINTS),
    async run(session) {
      const events = [await firstEvent(session)]
      await withWebhook(session, events, async ({ webhook: { id } }) => {
        const [host = ""] = INTERNAL_HOSTS
        expectFieldError(
          await changeTeam(session, WEBHOOK_ENDPOINTS.update, {
            params: { id },
            body: { url: `https://${host}/hook` },
          }),
          "url",
          "internal",
        )
      })
    },
  },
  {
    id: "webhooks.reauth",
    title:
      "нова підписка, інша її адреса й новий секрет — лише з паролем ще раз: 403 `reauth_required`",
    norm: "RIGHTS-4.3",
    needs: Object.values(WEBHOOK_ENDPOINTS),
    missing: missingReauth,
    async run(session) {
      const events = [await firstEvent(session)]
      await withWebhook(session, events, async ({ webhook: { id } }) => {
        // Новий вхід: пароля в цій сесії ще не вводили.
        const actor = await session.signIn("owner")
        // Та сама адреса пароля не потребує, а друга така підписка — ще й повтор: тестовий приймач у драйвері один.
        const another = new URL(testUrl(session))
        another.searchParams.set("check", uniqueMark())
        const body = { url: another.href, events, active: true }
        const params = { id }
        const created = await askTeam(session, WEBHOOK_ENDPOINTS.create, {
          actor,
          body,
        })
        await withCleanup(
          session,
          () => {
            expectError(created, "reauth_required")
          },
          () => removeAccepted(session, created),
        )
        for (const [endpoint, options] of [
          [WEBHOOK_ENDPOINTS.update, { params, body: { url: another.href } }],
          [WEBHOOK_ENDPOINTS.rotateSecret, { params }],
        ] as const)
          expectError(
            await askTeam(session, endpoint, { ...options, actor }),
            "reauth_required",
          )
      })
    },
  },
  {
    id: "webhooks.company",
    title: "підписка іншої компанії — як невідома: у списку немає, дії — 404",
    norm: "RIGHTS-13.5",
    needs: Object.values(WEBHOOK_ENDPOINTS),
    async run(session) {
      const event = await firstEvent(session)
      expectError(
        await askTeam(session, WEBHOOK_ENDPOINTS.list, viewer),
        "forbidden",
      )
      await withWebhook(session, [event], async ({ webhook, secret }) => {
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
    norm: "RIGHTS-13.6",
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
] as const satisfies readonly Scenario[]
