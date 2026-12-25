/**
 * Сценарій перевірки (ADR-0126): одне правило сервера з рішенням, що його описує. Сценарій кидає
 * `ConformanceFailure`, коли бекенд поводиться інакше; від засобу запуску тестів не залежить.
 */
import type { Endpoint } from "@/lib/endpoints"
import { AUTH_ENDPOINTS, meSchema, type Me } from "@/lib/auth-core"
import { RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"

import {
  createCookieFetch,
  type ConformanceDriver,
  type ConformanceFetch,
  type ResourceProbe,
} from "./conformance-driver"
import { reachableProbe } from "./conformance-graph"
import {
  ConformanceClient,
  ConformanceFailure,
  expectSaved,
  expectStatus,
  listOf,
  recordOf,
  type AnyRecord,
  type CallLog,
  type Reply,
  type SendOptions,
} from "./conformance-http"
import { DOCUMENT_BODY } from "./conformance-lines"
import {
  CONFORMANCE_COMPANIES,
  CONFORMANCE_PEOPLE,
  type ConformanceCompanyKey,
  type ConformancePersonKey,
} from "./conformance-seed"

export interface Scenario {
  /** Стала назва для `skip` драйвера: `records.conflict`. */
  readonly id: string
  readonly title: string
  /** Де описано правило: рішення кіта (`ADR-0002`) чи пункт норми прав (`RIGHTS-5.3`, `norm/rights.md`). */
  readonly norm: string
  /** Адреси, без яких правила не перевірити: проект назвав котрусь у `without` — сценарій пропущено. */
  readonly needs?: readonly Endpoint[]
  /** Чого бракує в драйвері, щоб перевірити правило; `undefined` — усе є. */
  readonly missing?: (driver: ConformanceDriver) => string | undefined
  readonly run: (session: ConformanceSession) => Promise<void>
}

/** Сценарій, що йде для кожного ресурсу драйвера. */
export interface ResourceScenario extends Omit<Scenario, "run" | "missing"> {
  /** Чого бракує в описі ресурсу, щоб перевірити правило; `undefined` — усе є. */
  readonly missing?: (probe: ResourceProbe) => string | undefined
  readonly run: (resource: ResourceBench) => Promise<void>
}

/** Правило про зміну: ресурс без `PATCH` його не має. */
export const cannotChange = ({
  unchangeable,
}: ResourceProbe): string | undefined =>
  unchangeable ? "запису не змінюють (`unchangeable`)" : undefined

const MARK_LENGTH = 8

/** Унікальний текст: записи, ролі й запрошення сценарію знаходяться за ним серед решти. */
export const uniqueMark = () =>
  `перевірка${crypto.randomUUID().replaceAll("-", "").slice(0, MARK_LENGTH)}`

/** Одна людина з перевірки: її запити, профіль і компанії. */
export interface SignedIn {
  readonly client: ConformanceClient
  readonly me: Me
  /** Підтвердити, що це та сама людина (`reauth_required`, ADR-0010). */
  readonly confirm: () => Promise<void>
  /** `id` компанії з перевірки на цьому сервері; людина в ній не працює — помилка. */
  readonly companyId: (key: ConformanceCompanyKey) => string
}

export interface Skipped {
  readonly id: string
  readonly note: string
  readonly resources: Set<string>
}

/** Один запуск перевірки: драйвер, входи людей (раз на людину) і журнал адрес. */
export class ConformanceSession {
  readonly driver: ConformanceDriver
  readonly calls: CallLog = new Map()
  /** Що сценарії не змогли перевірити: рядки підсумку. */
  readonly notes = new Set<string>()
  /** Пропущені сценарії: `id` і причина → ресурси, для яких їх пропущено (порожньо — для всіх). */
  readonly skips = new Map<string, Skipped>()
  /** Сценарії, які пройшли, і ресурси, на яких (порожньо — сценарій сервера). */
  readonly passed = new Map<string, Set<string>>()
  private readonly signedIn = new Map<ConformancePersonKey, Promise<SignedIn>>()

  constructor(driver: ConformanceDriver) {
    const resources = driver.resources.map(reachableProbe)
    this.driver = { ...driver, resources }
  }

  /** Сценарій пропущено: одна причина в кількох ресурсів — один рядок підсумку. */
  skipped(id: string, note: string, resource?: string): void {
    const key = `${id}: ${note}`
    const known = this.skips.get(key) ?? { id, note, resources: new Set() }
    if (resource) known.resources.add(resource)
    this.skips.set(key, known)
  }

  /** Сценарій пройшов — на сервері загалом чи на цьому ресурсі. */
  succeeded(id: string, resource?: string): void {
    const resources = this.passed.get(id) ?? new Set()
    if (resource) resources.add(resource)
    this.passed.set(id, resources)
  }

  /** Сценарії, що не йшли жодного разу: норму, яку вони стережуть, на цьому сервері не перевірено зовсім. */
  unchecked(): readonly string[] {
    const ids = new Set([...this.skips.values()].map(({ id }) => id))
    return [...ids].filter((id) => !this.passed.has(id)).sort()
  }

  /** Звідки браузер шле запити: застосунок на тому самому домені, що й API, або `appOrigin` драйвера. */
  get appOrigin(): string {
    return this.driver.appOrigin ?? new URL(this.driver.baseUrl).origin
  }

  private open(): ConformanceFetch {
    return this.driver.open?.() ?? createCookieFetch(this.appOrigin)
  }

  private clientOf(browser: ConformanceFetch): ConformanceClient {
    return new ConformanceClient(this.driver.baseUrl, browser, this.calls)
  }

  /** Гість: новий «браузер» без сесії. */
  guest(): ConformanceClient {
    return this.clientOf(this.open())
  }

  /** Людина з `conformance-seed`; вхід один на запуск. */
  as(key: ConformancePersonKey): Promise<SignedIn> {
    const known = this.signedIn.get(key)
    if (known) return known
    const started = this.signIn(key)
    this.signedIn.set(key, started)
    return started
  }

  /** Сесію людини завершив сценарій (блокування, вихід на всіх пристроях): далі — новий вхід. */
  forget(key: ConformancePersonKey): void {
    this.signedIn.delete(key)
  }

  /** Новий вхід людини: для сценаріїв, що псують сесію (вихід). */
  async signIn(key: ConformancePersonKey): Promise<SignedIn> {
    const person = CONFORMANCE_PEOPLE[key]
    const browser = this.open()
    const client = this.clientOf(browser)
    const { password } = this.driver
    const login = { ...person, password }
    if (this.driver.signIn) await this.driver.signIn(browser, login)
    else {
      const { email } = person
      const reply = await client.send(AUTH_ENDPOINTS.login, {
        body: { email, password },
      })
      expectSaved(reply)
    }
    const { reauth } = this.driver
    return this.profileOf(
      client,
      reauth ? () => reauth(browser, login) : undefined,
    )
  }

  /** Профіль того, хто вже ввійшов цим «браузером»; `confirm` — свій спосіб підтвердження драйвера. */
  async profileOf(
    client: ConformanceClient,
    confirm?: () => Promise<void>,
  ): Promise<SignedIn> {
    const reply = await client.send(AUTH_ENDPOINTS.me)
    expectStatus(reply, 200)
    const me = meSchema.parse(reply.body)
    const { password } = this.driver
    return {
      client,
      me,
      confirm:
        confirm ??
        (async () => {
          const body = { password }
          expectSaved(await client.send(AUTH_ENDPOINTS.reauth, { body }))
        }),
      companyId: (company) => {
        const { name } = CONFORMANCE_COMPANIES[company]
        const found = me.companies.find((item) => item.name === name)
        if (!found)
          throw new ConformanceFailure(
            `GET /me: у ${me.email} немає компанії «${name}» — засійте дані з conformance-seed`,
          )
        return found.id
      },
    }
  }

  resource(probe: ResourceProbe): ResourceBench {
    return new ResourceBench(this, probe)
  }
}

/** Де й від кого запит: типово — власник у «Північ». */
export interface Where extends Omit<SendOptions, "params"> {
  readonly person?: ConformancePersonKey
  readonly company?: ConformanceCompanyKey
  readonly id?: string
  /** Дія над записом чи над вибором (`:action` у шляху). */
  readonly action?: string
}

type Fields = Readonly<Record<string, unknown>>

/** Запити до одного ресурсу короткою формою. */
export class ResourceBench {
  readonly session: ConformanceSession
  readonly probe: ResourceProbe

  constructor(session: ConformanceSession, probe: ResourceProbe) {
    this.session = session
    this.probe = probe
  }

  mark = uniqueMark

  /** Людина іншої компанії називає «Північ»: членства немає, хоч у своїй вона може все. */
  async outsider(): Promise<Where> {
    const { companyId } = await this.session.as("owner")
    return {
      person: "stranger",
      company: "south",
      companyId: companyId("north"),
    }
  }

  async send(
    endpoint: Endpoint,
    { person = "owner", company = "north", id, action, ...options }: Where = {},
  ): Promise<Reply> {
    const { client, companyId } = await this.session.as(person)
    const { resource, schema, cardSchema = schema } = this.probe
    return client.send(endpoint, {
      companyId: companyId(company),
      record: endpoint.response === "list" ? schema : cardSchema,
      ...options,
      params: {
        resource,
        ...(id === undefined ? {} : { id }),
        ...(action === undefined ? {} : { action }),
      },
    })
  }

  list = (query: string, where?: Where) =>
    this.send(RESOURCE_ENDPOINTS.list, { ...where, query })
  one = (id: string, where?: Where) =>
    this.send(RESOURCE_ENDPOINTS.one, { ...where, id })
  create = (body: unknown, where?: Where) =>
    this.send(RESOURCE_ENDPOINTS.create, { ...where, body })
  update = (id: string, body: unknown, where?: Where) =>
    this.send(RESOURCE_ENDPOINTS.update, { ...where, id, body })
  remove = (id: string, where?: Where) =>
    this.send(RESOURCE_ENDPOINTS.remove, { ...where, id })

  /** Поля, які готує `prepare` опису: пов'язані записи тієї самої компанії створює «Власник». */
  private async prepared(
    text: string,
    wanted: Fields = {},
    company: ConformanceCompanyKey = "north",
  ): Promise<Fields> {
    const { session, probe } = this
    const inCompany = { company } as const
    return (
      (await probe.prepare?.(
        {
          created: (other, title, extra) =>
            session.resource(other).created(title, extra, inCompany),
          run: async (other, record, action) =>
            session.resource(other).ran(record, action, {}, inCompany),
        },
        text,
        wanted,
      )) ?? {}
    )
  }

  /** Тіло нового запису для компанії; `extra` — поля сценарію поверх опису. */
  body = async (
    text: string,
    extra: Fields = {},
    company?: ConformanceCompanyKey,
  ): Promise<Fields> => ({
    ...(this.probe.document?.hasLines ? DOCUMENT_BODY : {}),
    ...this.probe.create(text),
    ...(await this.prepared(text, extra, company)),
    ...extra,
  })

  /** Зміна `textField` разом із полями, від яких він залежить: назва клієнта — з його `clientId`. */
  change = async (text: string): Promise<Fields> => ({
    ...(await this.prepared(text)),
    [this.probe.textField]: text,
  })

  /** Створений запис: 201 і тіло з `id` та `version`. */
  async created(
    text: string,
    extra: Fields = {},
    where: Where = {},
  ): Promise<AnyRecord> {
    const body = await this.body(text, extra, where.company)
    const reply = await this.create(body, where)
    expectStatus(reply, 201)
    return recordOf(reply)
  }

  /** Дія над записом: `POST /<ресурс>/:id/<дія>` з версією запису. */
  act = (
    { id, version }: AnyRecord,
    action: string,
    body: Fields = {},
    where: Where = {},
  ) =>
    this.send(RESOURCE_ENDPOINTS.transition, {
      ...where,
      id,
      action,
      body: { version, ...body },
    })

  /** Запис після дії, яка мусить пройти. */
  async ran(
    record: AnyRecord,
    action: string,
    body?: Fields,
    where?: Where,
  ): Promise<AnyRecord> {
    const reply = await this.act(record, action, body, where)
    expectSaved(reply)
    return recordOf(reply)
  }

  /** Запис, яким він є на сервері зараз. */
  async read(id: string, where?: Where): Promise<AnyRecord> {
    const reply = await this.one(id, where)
    expectStatus(reply, 200)
    return recordOf(reply)
  }

  /**
   * Зміна з полями, які веде сервер. Відхилити їх цілком (422) він теж може (ADR-0112), та без них та сама
   * зміна мусить пройти: інакше 422 на будь-що виглядало б захистом. Повертає новий текст запису.
   */
  async changedDespite(
    { id, version }: AnyRecord,
    forged: Fields,
  ): Promise<string> {
    const text = this.mark()
    const change = { ...(await this.change(text)), version }
    const reply = await this.update(id, { ...change, ...forged })
    expectStatus(
      reply.status === 422 ? await this.update(id, change) : reply,
      200,
    )
    return text
  }

  /** Тексти `textField` рядків списку, у порядку відповіді. */
  async texts(query: string, where?: Where): Promise<unknown[]> {
    const reply = await this.list(query, where)
    expectStatus(reply, 200)
    return listOf(reply).data.map((row) => row[this.probe.textField])
  }
}

/** Рядок запиту: `query({ q: "а", page: 2 })`; значення-список — повтор ключа. */
export function query(
  params: Readonly<Record<string, string | number | readonly string[]>>,
): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params))
    for (const item of Array.isArray(value) ? value : [value])
      search.append(key, String(item))
  return search.toString()
}
