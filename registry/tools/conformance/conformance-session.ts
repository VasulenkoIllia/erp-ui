/**
 * Вхід і сесія (ADR-0003, ADR-0010): без сесії не працює жодна адреса, крім входу, хибний пароль не розкриває
 * акаунтів, фоновий запит сесії не продовжує, вихід її гасить. Cookie й чужий сайт — `conformance-cookies`.
 */
import { API_ENDPOINTS } from "@/lib/api-endpoints"
import { AUTH_ENDPOINTS } from "@/lib/auth-core"
import type { Endpoint, EndpointMap } from "@/lib/endpoints"
import { RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"
import { BACKGROUND_HEADER, SESSION_EXPIRES_HEADER } from "@/lib/session"
import { TIMELINE_ENDPOINTS } from "@/lib/timeline"

import type { ConformanceDriver, ResourceProbe } from "./conformance-driver"
import {
  ConformanceFailure,
  expectError,
  expectRule,
  expectSaved,
  expectStatus,
  inBatches,
  replyText,
  type Reply,
} from "./conformance-http"
import type { ConformanceSession, Scenario } from "./conformance-scenario"
import { CONFORMANCE_PEOPLE } from "./conformance-seed"

/** Відповіді «такої адреси тут немає». */
const ABSENT_STATUSES: ReadonlySet<number> = new Set([404, 405, 501])
/** Пауза між запитами: продовжена сесія закінчиться помітно пізніше за округлення до секунди. */
const EXPIRY_PAUSE_MS = 2_100
/** Сервер, що рахує кінець як «зараз + залишок», дає різницю до секунди й без продовження. */
const EXPIRY_ROUNDING_MS = 1_000

/** Адреси, які має кожен ресурс драйвера; решту адрес ресурсу (дії, закріплення) називає його опис. */
const BASIC_RESOURCE_ENDPOINTS: ReadonlySet<Endpoint> = new Set<Endpoint>([
  RESOURCE_ENDPOINTS.list,
  RESOURCE_ENDPOINTS.one,
  RESOURCE_ENDPOINTS.create,
  RESOURCE_ENDPOINTS.update,
  RESOURCE_ENDPOINTS.remove,
])
/** Значення параметрів шляху, що не є `id`: сервер може приймати лише відомі. */
const PARAM_SAMPLES: Readonly<Record<string, string>> = {
  kind: "logo",
  action: "archive",
}
const RESOURCE_PARAM = ":resource"

/** Адреси кіта, які є в проекті; `keep` — які з них потрібні сценарію. */
export function projectEndpoints(
  { without = [] }: ConformanceDriver,
  keep: (endpoint: Endpoint) => boolean,
): Endpoint[] {
  const absent = new Set<string>(without)
  const groups: [string, EndpointMap][] = Object.entries(API_ENDPOINTS)
  return groups
    .filter(([group]) => !absent.has(group))
    .flatMap(([, endpoints]) => Object.values(endpoints))
    .filter(
      (endpoint) =>
        !absent.has(`${endpoint.method} ${endpoint.path}`) && keep(endpoint),
    )
}

/** Чого з адрес сценарію проект не має: рядок для звіту; `undefined` — усе є. */
export function absentAddresses(
  driver: ConformanceDriver,
  needs: readonly Endpoint[] = [],
): string | undefined {
  const present = new Set(projectEndpoints(driver, () => true))
  const absent = needs.filter((endpoint) => !present.has(endpoint))
  return absent.length
    ? `адрес у проекті немає: ${absent.map(({ method, path }) => `${method} ${path}`).join(", ")}`
    : undefined
}

const paramNames = ({ path }: Endpoint) =>
  [...path.matchAll(/:(\w+)/g)].map(([, name = ""]) => name)

const expiryOf = (reply: Reply): number => {
  const value = reply.headers.get(SESSION_EXPIRES_HEADER) ?? ""
  const time = Date.parse(value)
  expectRule(
    reply,
    time > Date.now(),
    `заголовок ${SESSION_EXPIRES_HEADER} із майбутнім часом (прийшло «${value}»)`,
  )
  return time
}

const pause = () =>
  new Promise((resolve) => setTimeout(resolve, EXPIRY_PAUSE_MS))

interface GuestCall {
  readonly endpoint: Endpoint
  readonly resource?: string
  /** Дія документа чи масова дія з опису. */
  readonly action?: string
  /** `id` справжнього запису: сервер з обмеженням на вигляд `id` не відкине адреси ще до перевірки сесії. */
  readonly id: string
  /** Адреса є не в кожного ресурсу: 404 без сесії — не вада, але й не доказ. */
  readonly isOptional: boolean
}

/** Адреси, які ресурс має за своїм описом: 404 замість 401 на них — уже вада. */
function describedEndpoints(probe: ResourceProbe): ReadonlySet<Endpoint> {
  const { permanent, unchangeable, pins, timeline, document } = probe
  const described = new Set(BASIC_RESOURCE_ENDPOINTS)
  if (permanent) described.delete(RESOURCE_ENDPOINTS.remove)
  if (unchangeable) described.delete(RESOURCE_ENDPOINTS.update)
  if (pins) described.add(RESOURCE_ENDPOINTS.pin).add(RESOURCE_ENDPOINTS.unpin)
  if (timeline)
    for (const endpoint of Object.values(TIMELINE_ENDPOINTS))
      if (endpoint.path.includes(RESOURCE_PARAM)) described.add(endpoint)
  if (document) described.add(RESOURCE_ENDPOINTS.documentFlow)
  return described
}

/** Дії з опису: на вигаданій назві й сервер, що не перевіряє сесії, відповів би 404. */
function describedActions(
  { document, bulk }: ResourceProbe,
  endpoint: Endpoint,
): readonly string[] {
  if (endpoint === RESOURCE_ENDPOINTS.transition)
    return document?.transitions.map(({ id }) => id) ?? []
  return endpoint === RESOURCE_ENDPOINTS.bulk ? (bulk ?? []) : []
}

/** Запити гостя до одного запису: кожна дія опису окремо, бо маршрут на сервері в кожної може бути свій. */
function recordCalls(
  probe: ResourceProbe,
  id: string,
  endpoint: Endpoint,
): GuestCall[] {
  const call = { endpoint, resource: probe.resource, id }
  const actions = describedActions(probe, endpoint)
  if (actions.length)
    return actions.map((action) => ({ ...call, action, isOptional: false }))
  return [{ ...call, isOptional: !describedEndpoints(probe).has(endpoint) }]
}

/** Усі адреси проекту, що потребують сесії; адреси ресурсу — для кожного ресурсу драйвера. */
async function guestCalls(session: ConformanceSession): Promise<GuestCall[]> {
  const records: { probe: ResourceProbe; id: string }[] = []
  for (const probe of session.driver.resources) {
    const bench = session.resource(probe)
    const { id } = await bench.created(bench.mark())
    records.push({ probe, id })
  }
  const sampleId = records[0]?.id ?? "unknown"
  return projectEndpoints(
    session.driver,
    ({ access }) => access !== "guest",
  ).flatMap((endpoint): GuestCall[] =>
    endpoint.path.includes(RESOURCE_PARAM)
      ? records.flatMap(({ probe, id }) => recordCalls(probe, id, endpoint))
      : [{ endpoint, id: sampleId, isOptional: false }],
  )
}

const isAbsent = ({ status }: Reply) => ABSENT_STATUSES.has(status)

/** Рядок підсумку: на яких адресах ресурсів 404 прийшов замість 401. */
function absentNote(calls: readonly GuestCall[]): string {
  const counts = new Map<string, number>()
  for (const { resource = "" } of calls)
    counts.set(resource, (counts.get(resource) ?? 0) + 1)
  const text = [...counts]
    .map(([resource, count]) => `${resource} — ${String(count)}`)
    .join(", ")
  return `Без сесії 404 замість 401 на додаткових адресах ресурсів (${text}): таких адрес у ресурсу немає, або сервер шукає запис раніше, ніж перевіряє сесію.`
}

export const SESSION_SCENARIOS = [
  {
    id: "session.login",
    title: "вхід паролем дає сесію й профіль із компаніями та правами",
    norm: "ADR-0003",
    async run(session) {
      const { client, me, companyId } = await session.as("owner")
      const reply = await client.send(AUTH_ENDPOINTS.me)
      expectRule(
        reply,
        me.email === CONFORMANCE_PEOPLE.owner.email,
        `email ${CONFORMANCE_PEOPLE.owner.email}`,
      )
      expectRule(
        reply,
        me.companyId === companyId("north"),
        "типова компанія — перша з засіву",
      )
    },
  },
  {
    id: "session.wrong-password",
    title: "хибний пароль і невідома адреса — однакова відмова 401",
    norm: "ADR-0010",
    async run(session) {
      const { email } = CONFORMANCE_PEOPLE.stranger
      const attempt = (address: string) =>
        session.guest().send(AUTH_ENDPOINTS.login, {
          body: { email: address, password: "wrong-password" },
        })
      const known = await attempt(email)
      const unknown = await attempt(`unknown-${crypto.randomUUID()}@x.example`)
      const { message } = expectError(known, "unauthenticated")
      const other = expectError(unknown, "unauthenticated")
      // Різний текст розкрив би, чи є такий акаунт.
      expectRule(
        unknown,
        other.message === message,
        `той самий текст «${message}»`,
      )
    },
  },
  {
    id: "session.guest",
    title: "без сесії кожна адреса, крім входу, відмовляє 401",
    norm: "ADR-0003",
    async run(session) {
      const guest = session.guest()
      const calls = await guestCalls(session)
      const answers = await inBatches(calls, async (call) => {
        const { endpoint, resource, action, id } = call
        const known: Readonly<Record<string, string>> = {
          ...PARAM_SAMPLES,
          ...(resource ? { resource } : {}),
          ...(action ? { action } : {}),
        }
        const params = Object.fromEntries(
          paramNames(endpoint).map((name) => [name, known[name] ?? id]),
        )
        const reply = await guest.raw(endpoint, {
          params,
          ...(endpoint.request ? { body: {} } : {}),
        })
        return { call, reply }
      })
      const open = answers.filter(({ reply }) => reply.status !== 401)
      const absent = open.filter(
        ({ call, reply }) => isAbsent(reply) && call.isOptional,
      )
      if (absent.length)
        session.notes.add(absentNote(absent.map(({ call }) => call)))
      const problems = open
        .filter((answer) => !absent.includes(answer))
        .map(({ call: { endpoint }, reply }) => {
          const hint = isAbsent(reply)
            ? `; адреси в проекті немає — додайте "${endpoint.method} ${endpoint.path}" у \`without\``
            : ""
          return `${reply.address} → ${replyText(reply)}${hint}`
        })
      if (problems.length)
        throw new ConformanceFailure(
          `Без сесії очікували 401:\n${problems.join("\n")}`,
        )
    },
  },
  {
    id: "session.expiry",
    title:
      "відповідь каже, коли закінчиться сесія, а фоновий запит її не продовжує",
    norm: "ADR-0010",
    async run(session) {
      const { client, companyId } = await session.signIn("owner")
      const before = expiryOf(await client.send(AUTH_ENDPOINTS.me))
      const headers = { [BACKGROUND_HEADER]: "1" }
      const [probe] = session.driver.resources
      await pause()
      await client.send(AUTH_ENDPOINTS.me, { headers })
      // Заголовок має кожна відповідь, а не лише `/me`.
      if (probe)
        expiryOf(
          await client.send(RESOURCE_ENDPOINTS.list, {
            headers,
            companyId: companyId("north"),
            params: { resource: probe.resource },
            record: probe.schema,
          }),
        )
      // Після двох фонових: сервер, що пише заголовок до продовження, у них самих показав би старий час.
      const background = await client.send(AUTH_ENDPOINTS.me, { headers })
      expectRule(
        background,
        expiryOf(background) - before < EXPIRY_ROUNDING_MS,
        `той самий кінець сесії після запитів із ${BACKGROUND_HEADER}`,
      )
      // Сервер, що продовжує сесію не частіше раз на хвилину, пройшов би попередню перевірку й без правила.
      await pause()
      const plain = await client.send(AUTH_ENDPOINTS.me)
      const known = expiryOf(plain)
      if (known - before < EXPIRY_ROUNDING_MS)
        session.notes.add(
          "session.expiry: звичайний запит теж не продовжив сесії за кілька секунд, тож правило фонового запиту не доведено",
        )
      const [extend] = projectEndpoints(
        session.driver,
        (endpoint) => endpoint === AUTH_ENDPOINTS.sessionExtend,
      )
      if (!extend) {
        session.notes.add(
          "session.expiry: адреси «Продовжити роботу» в проекті немає, її не перевірено",
        )
        return
      }
      await pause()
      expectSaved(await client.send(extend))
      const active = await client.send(AUTH_ENDPOINTS.me, { headers })
      expectRule(
        active,
        expiryOf(active) - known >= EXPIRY_ROUNDING_MS,
        "пізніший кінець сесії після «Продовжити роботу»",
      )
    },
  },
  {
    id: "session.logout",
    title: "після виходу профіль — 401",
    norm: "ADR-0003",
    async run(session) {
      const { client } = await session.signIn("owner")
      expectStatus(await client.send(AUTH_ENDPOINTS.logout), 204)
      expectError(await client.send(AUTH_ENDPOINTS.me), "unauthenticated")
    },
  },
] as const satisfies readonly Scenario[]
