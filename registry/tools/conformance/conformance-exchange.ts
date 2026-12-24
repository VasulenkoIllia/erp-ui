/**
 * Документ у валюті (ADR-0071): курс своєї компанії на дату чи останній попередній, сума в базовій валюті, курс,
 * закріплений проведенням. Без `rates` у драйвері групу пропущено.
 */
import {
  convertMinorAmount,
  documentExchangeSchema,
  type DocumentExchange,
} from "@/lib/currency-conversion"
import { addDays } from "@/lib/dates"

import {
  actWithReason,
  documentOf,
  hasAction,
  withoutTrait,
} from "./conformance-graph"
import {
  expectRule,
  expectStatus,
  recordOf,
  type AnyRecord,
  type Reply,
} from "./conformance-http"
import { currencyOf, randomDay, tablesOf, withRates } from "./conformance-rates"
import type { ResourceBench, ResourceScenario } from "./conformance-scenario"
import { CONFORMANCE_COMPANIES } from "./conformance-seed"

const BASE_CURRENCY = CONFORMANCE_COMPANIES.north.currency
/** Дві копійкові системи: у долара два знаки після коми, у єни жодного. */
const DOCUMENT_CURRENCIES = ["USD", "JPY"] as const
/** Раніше за будь-який курс: сервер його не знає. */
const DAY_WITHOUT_RATE = "1990-01-10"

const exchangeOf = (reply: Reply): DocumentExchange | undefined =>
  documentExchangeSchema.safeParse(recordOf(reply).exchange).data

/** Блок `exchange` за курсом таблиці: сума — від підсумку документа, половина копійки від нуля. */
function expectExchange(
  bench: ResourceBench,
  reply: Reply,
  { rate, rateDate }: { rate: number; rateDate: string },
  rule: string,
): void {
  const record = recordOf(reply)
  const total = Number(record[documentOf(bench).totalField])
  const baseTotal = convertMinorAmount(
    total,
    String(record.currency),
    rate,
    BASE_CURRENCY,
  )
  const exchange = exchangeOf(reply)
  expectRule(
    reply,
    exchange?.baseCurrency === BASE_CURRENCY &&
      exchange.rate === rate &&
      exchange.rateDate === rateDate &&
      exchange.baseTotal === baseTotal,
    `${rule}: курс ${String(rate)} на ${rateDate}, сума ${String(baseTotal)} у ${BASE_CURRENCY}`,
  )
}

/** Дати документа у валюті. */
const inCurrency = (bench: ResourceBench, currency: string, date: string) => {
  const { dueField } = documentOf(bench)
  return { currency, date, ...(dueField ? { [dueField]: date } : {}) }
}

const missing = withoutTrait("hasExchange")

export const EXCHANGE_SCENARIOS = [
  {
    id: "exchange.rate",
    title:
      "документ у валюті: курс на його дату чи останній попередній, сума — у базовій валюті",
    norm: "ADR-0071",
    missing,
    async run(bench) {
      const { session } = bench
      for (const currency of DOCUMENT_CURRENCIES)
        await withRates(session, currency, ({ add }) =>
          withRates(
            session,
            currency,
            async ({ add: addInSouth }) => {
              const date = randomDay()
              const earlier = addDays(date, -3)
              await add(earlier, 27.123_456)
              // Курс пізнішої дати документові не підходить, курс іншої компанії — теж, хоч він і на саму дату.
              await add(addDays(date, 1), 99.5)
              await addInSouth(date, 88.5)
              const extra = inCurrency(bench, currency, date)
              const reply = await bench.create(
                await bench.body(bench.mark(), extra),
              )
              expectStatus(reply, 201)
              expectExchange(
                bench,
                reply,
                { rate: 27.123_456, rateDate: earlier },
                "останній попередній курс",
              )
            },
            { company: "south" },
          ),
        )
      const plain = await bench.create(await bench.body(bench.mark()))
      expectStatus(plain, 201)
      expectRule(
        plain,
        recordOf(plain).exchange == null,
        "`exchange: null` у базовій валюті",
      )
    },
  },
  {
    id: "exchange.fixed",
    title:
      "проведення закріплює курс: зміна таблиці документа не чіпає, сторно бере той самий курс із мінусом",
    norm: "ADR-0071",
    missing,
    async run(bench) {
      const { isBornSubmitted } = documentOf(bench)
      const { rates } = tablesOf(bench.session)
      await withRates(bench.session, "USD", async ({ add }) => {
        const date = randomDay()
        const extra = inCurrency(bench, "USD", date)
        const old = { rate: 27.5, rateDate: addDays(date, -3) }
        await add(old.rateDate, old.rate)
        const created = await bench.created(bench.mark(), extra)
        let used = old
        let latest: AnyRecord | undefined
        if (!isBornSubmitted) {
          // Поки документ чернетка, курс свіжий: проведення бере той, що є на його дату вже зараз.
          used = { rate: 28.25, rateDate: date }
          latest = await add(date, used.rate)
          const reply = await bench.act(created, "submit")
          expectExchange(bench, reply, used, "курс на мить проведення")
        }
        const changed = latest
          ? await rates.update(latest.id, {
              rate: 31.75,
              version: latest.version,
            })
          : undefined
        if (changed) expectStatus(changed, 200)
        else await add(date, 31.75)
        const seen = await bench.one(created.id)
        expectStatus(seen, 200)
        expectExchange(bench, seen, used, "курс після зміни таблиці")
        if (!hasAction(bench.probe, "reverse")) return
        const reversal = await actWithReason(bench, recordOf(seen), "reverse")
        expectStatus(reversal, 201)
        expectExchange(bench, reversal, used, "курс сторно — першого документа")
      })
    },
  },
  {
    id: "exchange.none",
    title: "без курсу документ створюють і проводять, поля курсу порожні",
    norm: "ADR-0071",
    missing,
    async run(bench) {
      const { currencies } = tablesOf(bench.session)
      await currencyOf(currencies, "USD")
      const created = await bench.created(
        bench.mark(),
        inCurrency(bench, "USD", DAY_WITHOUT_RATE),
      )
      if (!documentOf(bench).isBornSubmitted) await bench.ran(created, "submit")
      const seen = await bench.one(created.id)
      expectStatus(seen, 200)
      const exchange = exchangeOf(seen)
      expectRule(
        seen,
        exchange?.baseCurrency === BASE_CURRENCY &&
          exchange.rate === null &&
          exchange.rateDate === null &&
          exchange.baseTotal === null,
        "блок `exchange` з порожніми rate, rateDate і baseTotal",
      )
    },
  },
] as const satisfies readonly ResourceScenario[]
