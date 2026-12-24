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
import {
  ConformanceClient,
  ConformanceFailure,
  expectStatus,
  listOf,
  recordOf,
  type AnyRecord,
  type CallLog,
  type Reply,
  type SendOptions,
} from "./conformance-http"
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
  /** Рішення, що описує правило: `ADR-0002`. */
  readonly norm: string
  readonly run: (session: ConformanceSession) => Promise<void>
}

/** Сценарій, що йде для кожного ресурсу драйвера. */
export interface ResourceScenario extends Omit<Scenario, "run"> {
  /** Чого бракує в описі ресурсу, щоб перевірити правило; `undefined` — усе є. */
  readonly missing?: (probe: ResourceProbe) => string | undefined
  readonly run: (resource: ResourceBench) => Promise<void>
}

const MARK_LENGTH = 8

/** Одна людина з перевірки: її запити, профіль і компанії. */
export interface SignedIn {
  readonly client: ConformanceClient
  readonly me: Me
  /** `id` компанії з перевірки на цьому сервері; людина в ній не працює — помилка. */
  readonly companyId: (key: ConformanceCompanyKey) => string
}

/** Один запуск перевірки: драйвер, входи людей (раз на людину) і журнал адрес. */
export class ConformanceSession {
  readonly driver: ConformanceDriver
  readonly calls: CallLog = new Map()
  /** Що сценарії не змогли перевірити: рядки підсумку. */
  readonly notes = new Set<string>()
  private readonly signedIn = new Map<ConformancePersonKey, Promise<SignedIn>>()

  constructor(driver: ConformanceDriver) {
    this.driver = driver
  }

  /** Звідки браузер шле запити: застосунок на тому самому домені, що й API, або `appOrigin` драйвера. */
  get appOrigin(): string {
    return this.driver.appOrigin ?? new URL(this.driver.baseUrl).origin
  }

  private open(): ConformanceFetch {
    return this.driver.open?.() ?? createCookieFetch(this.appOrigin)
  }

  /** Гість: новий «браузер» без сесії. */
  guest(): ConformanceClient {
    return new ConformanceClient(this.driver.baseUrl, this.open(), this.calls)
  }

  /** Людина з `conformance-seed`; вхід один на запуск. */
  as(key: ConformancePersonKey): Promise<SignedIn> {
    const known = this.signedIn.get(key)
    if (known) return known
    const started = this.signIn(key)
    this.signedIn.set(key, started)
    return started
  }

  /** Новий вхід людини: для сценаріїв, що псують сесію (вихід). */
  async signIn(key: ConformancePersonKey): Promise<SignedIn> {
    const person = CONFORMANCE_PEOPLE[key]
    const browser = this.open()
    const client = new ConformanceClient(
      this.driver.baseUrl,
      browser,
      this.calls,
    )
    const { password } = this.driver
    if (this.driver.signIn)
      await this.driver.signIn(browser, { ...person, password })
    else {
      const { email } = person
      const reply = await client.send(AUTH_ENDPOINTS.login, {
        body: { email, password },
      })
      expectStatus(reply, 200)
    }
    const reply = await client.send(AUTH_ENDPOINTS.me)
    expectStatus(reply, 200)
    const me = meSchema.parse(reply.body)
    return {
      client,
      me,
      companyId: (company) => {
        const { name } = CONFORMANCE_COMPANIES[company]
        const found = me.companies.find((item) => item.name === name)
        if (!found)
          throw new ConformanceFailure(
            `GET /me: у ${person.email} немає компанії «${name}» — засійте дані з conformance-seed`,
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
export interface Where extends Omit<SendOptions, "params" | "record"> {
  readonly person?: ConformancePersonKey
  readonly company?: ConformanceCompanyKey
  readonly id?: string
}

/** Запити до одного ресурсу короткою формою. */
export class ResourceBench {
  readonly session: ConformanceSession
  readonly probe: ResourceProbe

  constructor(session: ConformanceSession, probe: ResourceProbe) {
    this.session = session
    this.probe = probe
  }

  /** Унікальний текст: записи цього сценарію знаходяться пошуком серед решти. */
  mark(): string {
    return `перевірка${crypto.randomUUID().replaceAll("-", "").slice(0, MARK_LENGTH)}`
  }

  async send(
    endpoint: Endpoint,
    { person = "owner", company = "north", id, ...options }: Where = {},
  ): Promise<Reply> {
    const { client, companyId } = await this.session.as(person)
    const { resource, schema } = this.probe
    return client.send(endpoint, {
      companyId: companyId(company),
      ...options,
      params: { resource, ...(id === undefined ? {} : { id }) },
      record: schema,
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

  /** Створений запис: 201 і тіло з `id` та `version`. */
  async created(
    text: string,
    extra: Record<string, unknown> = {},
    where?: Where,
  ): Promise<AnyRecord> {
    const reply = await this.create(
      { ...this.probe.create(text), ...extra },
      where,
    )
    expectStatus(reply, 201)
    return recordOf(reply)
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
