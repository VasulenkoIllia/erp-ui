/**
 * Валюти й курси компанії (ADR-0043): код ISO, один курс на валюту й дату, джерело від сервера, права й межа компанії.
 * Документ у валюті — `conformance-exchange`. Без `rates` у драйвері групу пропущено.
 */
import { addDays } from "@/lib/dates"
import { RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"

import type { ConformanceDriver, ResourceProbe } from "./conformance-driver"
import {
  ConformanceSkip,
  expectError,
  expectFieldError,
  expectRule,
  expectStatus,
  listOf,
  recordOf,
  type AnyRecord,
  type Reply,
} from "./conformance-http"
import {
  query,
  type ConformanceSession,
  type ResourceBench,
  type Scenario,
  type Where,
} from "./conformance-scenario"
import { withCleanup } from "./conformance-team"

/** Валюта правил довідника: документів у ній сценарії не мають. */
const DIRECTORY_CURRENCY = "CHF"
/** Шість знаків після коми: стільки курс зберігає. */
const KNOWN_RATE = 45.123_456
/** Курсів цих років ніхто не вводить: таблиця сервера сценарію не заважає. */
const FIRST_DAY = "2001-01-10"
const DAYS_SPAN = 6_800
const south = { company: "south" } as const

export const randomDay = () =>
  addDays(FIRST_DAY, Math.floor(Math.random() * DAYS_SPAN))

/** Ресурси модуля A1 як звичайні: код і курс — тіло контракту, а не довільний текст. */
export function tablesOf(session: ConformanceSession) {
  const { rates } = session.driver
  if (!rates) throw new ConformanceSkip(NO_RATES)
  const bench = (
    probe: Pick<ResourceProbe, "resource" | "schema">,
    textField: string,
  ) =>
    session.resource({
      ...probe,
      textField,
      create: (value) => ({ [textField]: value }),
    })
  return {
    currencies: bench(rates.currencies, "code"),
    rates: bench(rates.rates, "currency"),
  }
}

const NO_RATES = "у драйвері немає `rates` (ratesConformance модуля A1)"
const missingRates = ({ rates }: ConformanceDriver) =>
  rates ? undefined : NO_RATES

/** Валюта компанії: сервер її вже має або додаємо. */
export async function currencyOf(
  currencies: ResourceBench,
  code: string,
  where?: Where,
): Promise<AnyRecord> {
  const list = await currencies.list(query({ code }), where)
  expectStatus(list, 200)
  const [known] = listOf(list).data
  return known ?? currencies.created(code, {}, where)
}

interface RateEntry {
  /** Новий курс: дата й скільки базової валюти коштує одиниця цієї. */
  readonly add: (date: string, rate: number) => Promise<AnyRecord>
  /** Тіло, яке сервер може й відхилити; прийнятий курс прибирається разом із рештою. */
  readonly attempt: (body: unknown) => Promise<Reply>
}

/** Курси на час сценарію: наприкінці їх немає, і таблиця компанії та сама. */
export async function withRates(
  session: ConformanceSession,
  currency: string,
  run: (entry: RateEntry) => Promise<void>,
  where?: Where,
): Promise<void> {
  const { currencies, rates } = tablesOf(session)
  await currencyOf(currencies, currency, where)
  const added: string[] = []
  const attempt = async (body: unknown) => {
    const reply = await rates.create(body, where)
    if (reply.status < 400) added.push(recordOf(reply).id)
    return reply
  }
  await withCleanup(
    session,
    () =>
      run({
        attempt,
        add: async (date, rate) => {
          const reply = await attempt({ currency, date, rate })
          expectStatus(reply, 201)
          return recordOf(reply)
        },
      }),
    async () => {
      for (const id of added) expectStatus(await rates.remove(id, where), 204)
    },
  )
}

export const RATE_SCENARIOS = [
  {
    id: "rates.currency",
    title:
      "валюта: код ISO не повторюється, нова активна, видалити не можна — лише вимкнути",
    norm: "ADR-0043",
    missing: missingRates,
    async run(session) {
      const { currencies } = tablesOf(session)
      const known = await currencyOf(currencies, DIRECTORY_CURRENCY)
      for (const [code, issue] of [
        [DIRECTORY_CURRENCY, "duplicate"],
        ["chf", "invalid"],
        ["ФРАНК", "invalid"],
      ] as const)
        expectFieldError(await currencies.create({ code }), "code", issue)
      const { client, companyId } = await session.as("owner")
      const removed = await client.raw(RESOURCE_ENDPOINTS.remove, {
        companyId: companyId("north"),
        params: { resource: currencies.probe.resource, id: known.id },
      })
      expectRule(
        removed,
        removed.status >= 400 && removed.status < 500,
        "відмову: валюта лишається в старих документах",
      )
      let { version } = await currencies.read(known.id)
      for (const active of [false, true]) {
        const reply = await currencies.update(known.id, { active, version })
        expectStatus(reply, 200)
        const record = recordOf(reply)
        expectRule(reply, record.active === active, `active: ${String(active)}`)
        ;({ version } = record)
      }
    },
  },
  {
    id: "rates.rate",
    title:
      "курс: один на валюту й дату, джерело ставить сервер, замалий — 422; останній курс — у валюті",
    norm: "ADR-0043",
    missing: missingRates,
    async run(session) {
      const { currencies, rates } = tablesOf(session)
      await withRates(session, DIRECTORY_CURRENCY, async ({ add, attempt }) => {
        const date = randomDay()
        const added = await add(date, KNOWN_RATE)
        const seen = await rates.one(added.id)
        expectStatus(seen, 200)
        expectRule(
          seen,
          recordOf(seen).rate === KNOWN_RATE &&
            recordOf(seen).source === "manual",
          `rate ${String(KNOWN_RATE)} і source "manual"`,
        )
        const body = { currency: DIRECTORY_CURRENCY, date, rate: 45 }
        for (const [changes, field, code] of [
          [{}, "date", "duplicate"],
          [{ date: `${date}T00:00:00.000Z` }, "date", "invalid"],
          [{ date: addDays(date, 1), rate: 0.000_000_1 }, "rate", "invalid"],
        ] as const)
          expectFieldError(await attempt({ ...body, ...changes }), field, code)
        // Джерело з тіла: сервер його не бере, інакше ручний курс видавав би себе за курс НБУ.
        const forged = await attempt({
          ...body,
          date: addDays(date, 2),
          source: "nbu",
        })
        if (forged.status !== 422) {
          expectStatus(forged, 201)
          const { source } = recordOf(forged)
          expectRule(forged, source === "manual", 'source "manual"')
        }
        const list = await rates.list(
          query({ currency: DIRECTORY_CURRENCY, sort: "-date", perPage: 1 }),
        )
        expectStatus(list, 200)
        const [latest] = listOf(list).data
        const table = await currencies.list(query({ code: DIRECTORY_CURRENCY }))
        expectStatus(table, 200)
        const [currency] = listOf(table).data
        expectRule(
          table,
          currency?.latestRate === latest?.rate &&
            currency?.latestRateDate === latest?.date,
          `latestRate ${String(latest?.rate)} на ${String(latest?.date)}`,
        )
      })
    },
  },
  {
    id: "rates.rights",
    title:
      "курс і валюту змінює лише людина з правом і у своїй компанії: інакше 403, а курсу іншої компанії немає — 404",
    norm: "RIGHTS-2.4",
    missing: missingRates,
    async run(session) {
      const { currencies, rates } = tablesOf(session)
      await withRates(session, DIRECTORY_CURRENCY, async ({ add }) => {
        const date = randomDay()
        const { id, version } = await add(date, KNOWN_RATE)
        const currency = await currencies.read(
          (await currencyOf(currencies, DIRECTORY_CURRENCY)).id,
        )
        const change = { rate: KNOWN_RATE + 1, version }
        const outsider = await rates.outsider()
        for (const where of [{ person: "viewer" } as const, outsider]) {
          expectError(await rates.create({}, where), "forbidden")
          expectError(await rates.update(id, change, where), "forbidden")
          expectError(await rates.remove(id, where), "forbidden")
          expectError(await currencies.create({}, where), "forbidden")
          expectError(
            await currencies.update(
              currency.id,
              { active: false, version: currency.version },
              where,
            ),
            "forbidden",
          )
        }
        expectError(await rates.list("", outsider), "forbidden")
        for (const [table, record] of [
          [rates, id],
          [currencies, currency.id],
        ] as const) {
          const list = await table.list(query({ id: record }), south)
          expectStatus(list, 200)
          expectRule(
            list,
            listOf(list).total === 0,
            `порожню добірку: ${table.probe.resource}:${record} — іншої компанії`,
          )
        }
        expectError(await rates.one(id, south), "not_found")
        expectError(await rates.update(id, change, south), "not_found")
        expectError(await rates.remove(id, south), "not_found")
        const seen = await rates.one(id)
        expectStatus(seen, 200)
        expectRule(
          seen,
          recordOf(seen).rate === KNOWN_RATE,
          `той самий курс ${String(KNOWN_RATE)}`,
        )
      })
    },
  },
] as const satisfies readonly Scenario[]
