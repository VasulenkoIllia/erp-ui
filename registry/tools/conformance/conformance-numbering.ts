/**
 * Нумерація документів (ADR-0058): номер на проведенні з лічильника серії, свій лічильник року дати документа,
 * зайнятий номер пропускають, одночасні проведення не отримують одного номера. Шаблон серії сценарії міняють на
 * час перевірки й повертають.
 */
import type { CalendarDate } from "@/lib/dates"
import {
  counterScope,
  formatDocumentNumber,
  NUMBERING_ENDPOINTS,
  NUMBERING_TEMPLATE_MAX_LENGTH,
  numberingCounterSchema,
  numberingSeriesSchema,
  type NumberingCounter,
  type NumberingSeries,
} from "@/lib/numbering"

import { documentOf, submitted } from "./conformance-graph"
import {
  expectError,
  expectFieldError,
  expectRule,
  expectSaved,
  expectStatus,
  inBatches,
  listOf,
  recordOf,
  type AnyRecord,
} from "./conformance-http"
import {
  query,
  type ConformanceSession,
  type ResourceBench,
  type ResourceScenario,
  type Where,
} from "./conformance-scenario"
import { askTeam, withCleanup, type TeamCall } from "./conformance-team"

const CONCURRENT_DOCUMENTS = 5
const south = { company: "south" } as const
/** Рік, якого в засіві ще не було: лічильник почнеться з одиниці. */
const OLDEST_YEAR = 1801
const CENTURY = 100
const SERIES_PAGE = 100

/** Початок шаблону, який ставить лише набір: побачений до сценарію — слід обірваного запуску. */
const OWN_TEMPLATE = "перевірка-"

/** Хибні шаблони з кодом біля поля; правила — `numberingTemplateIssue`. */
const BAD_TEMPLATES = [
  [{ template: "" }, "required"],
  [
    { template: `{####}${"а".repeat(NUMBERING_TEMPLATE_MAX_LENGTH)}` },
    "too_long",
  ],
  [{ template: "Д-{####}-{DAY}" }, "unknown_token"],
  [{ template: "Д-{YYYY}" }, "counter_required"],
  [{ template: "{####}-{##}", resetYearly: false }, "counter_duplicate"],
  [{ template: "Д-{####}", resetYearly: true }, "year_required"],
  [
    { template: "Д-{YYYY}-{####}", resetYearly: true, perBranch: true },
    "branch_required",
  ],
] as const

/** Серія ресурсу: її створює сервер, клієнт лише міняє шаблон. */
async function seriesOf(
  session: ConformanceSession,
  resource: string,
): Promise<NumberingSeries> {
  const reply = await askTeam(session, NUMBERING_ENDPOINTS.series, {
    query: query({ resource, perPage: SERIES_PAGE }),
  })
  expectStatus(reply, 200)
  const found = listOf(reply).data.find((item) => item.resource === resource)
  expectRule(reply, found !== undefined, `серію номерів ресурсу ${resource}`)
  return numberingSeriesSchema.parse(found)
}

async function countersOf(
  session: ConformanceSession,
  { id }: NumberingSeries,
): Promise<readonly NumberingCounter[]> {
  const counters: NumberingCounter[] = []
  // Лічильників у серії більше з кожним роком: усі сторінки, а не перша.
  for (let page = 1; ; page += 1) {
    const reply = await askTeam(session, NUMBERING_ENDPOINTS.counters, {
      query: query({ series: id, page, perPage: SERIES_PAGE }),
    })
    expectStatus(reply, 200)
    const { data, total } = reply.body as { data: unknown[]; total: number }
    counters.push(...data.map((item) => numberingCounterSchema.parse(item)))
    if (!data.length || counters.length >= total) return counters
  }
}

const lastValue = (
  counters: readonly NumberingCounter[],
  series: NumberingSeries,
  date: CalendarDate,
): number => {
  const scope = counterScope(series, { date })
  return (
    counters.find(
      ({ branchId, year }) =>
        branchId === scope.branchId && year === scope.year,
    )?.value ?? 0
  )
}

const changeSeries = (
  session: ConformanceSession,
  { id, version }: NumberingSeries,
  changes: Readonly<Record<string, unknown>>,
  call?: TeamCall,
) =>
  askTeam(session, NUMBERING_ENDPOINTS.updateSeries, {
    ...call,
    params: { id },
    body: { ...changes, version },
  })

/** Після сценарію серія така, як була, — і тоді, коли сервер прийняв шаблон, який мав відхилити. */
const keepingSeries = (
  { session, probe }: ResourceBench,
  before: NumberingSeries,
  run: () => Promise<void>,
): Promise<void> => {
  // Який шаблон був до того запуску, набір не знає: повернути його може лише людина.
  if (before.template.startsWith(OWN_TEMPLATE))
    session.notes.add(
      `Шаблон «${before.template}» серії ${probe.resource} лишився від обірваного запуску: поверніть свій.`,
    )
  return withCleanup(session, run, async () => {
    const latest = await seriesOf(session, probe.resource)
    if (latest.version === before.version) return
    const { template, resetYearly, perBranch } = before
    expectSaved(
      await changeSeries(session, latest, { template, resetYearly, perBranch }),
    )
  })
}

/** Серія з іншим шаблоном на час сценарію. */
async function withSeries(
  bench: ResourceBench,
  changes: Pick<NumberingSeries, "template" | "resetYearly">,
  run: (series: NumberingSeries) => Promise<void>,
): Promise<void> {
  const { session, probe } = bench
  const before = await seriesOf(session, probe.resource)
  await keepingSeries(bench, before, async () => {
    const reply = await changeSeries(session, before, {
      ...changes,
      perBranch: false,
    })
    expectSaved(reply)
    await run(numberingSeriesSchema.parse(reply.body))
  })
}

/** Проведений документ із датою; друга дата документа — та сама. */
const datedOn = (bench: ResourceBench, date: CalendarDate, where?: Where) => {
  const { dueField } = documentOf(bench)
  const dates = { date, ...(dueField ? { [dueField]: date } : {}) }
  return submitted(bench, dates, where)
}

/** Останні дві цифри року, за якими в жодному з двох століть лічильника ще немає. */
function freeYear(counters: readonly NumberingCounter[]): number {
  const taken = new Set(counters.map(({ year }) => year))
  let year = OLDEST_YEAR + Math.floor(Math.random() * (CENTURY - 1))
  while (taken.has(year) || taken.has(year + CENTURY)) year += 1
  return year
}

export const NUMBERING_SCENARIOS = [
  {
    id: "numbering.next",
    title: "номер — за шаблоном серії й наступним значенням лічильника",
    norm: "ADR-0058",
    needs: Object.values(NUMBERING_ENDPOINTS),
    async run(bench) {
      const { session } = bench
      const series = await seriesOf(session, bench.probe.resource)
      const numbers = new Set<unknown>()
      for (let round = 0; round < 2; round += 1) {
        const before = await countersOf(session, series)
        const record = await submitted(bench)
        const seen = await bench.one(record.id)
        expectStatus(seen, 200)
        const date = String(record.date)
        const value = lastValue(await countersOf(session, series), series, date)
        const expected = formatDocumentNumber(series.template, { date, value })
        expectRule(
          seen,
          value > lastValue(before, series, date) &&
            recordOf(seen).number === expected,
          `number "${String(expected)}": шаблон ${series.template}, нове значення лічильника ${String(value)}`,
        )
        expectRule(
          seen,
          !numbers.has(record.number),
          "номер, якого попередній документ не мав",
        )
        numbers.add(record.number)
      }
    },
  },
  {
    id: "numbering.concurrent",
    title: "одночасні проведення різних документів — різні номери",
    norm: "ADR-0058",
    async run(bench) {
      const { isBornSubmitted } = documentOf(bench)
      const marks = Array.from({ length: CONCURRENT_DOCUMENTS }, bench.mark)
      const submits = isBornSubmitted
        ? (await inBatches(marks, (text) => bench.body(text))).map(
            (body) => () => bench.create(body),
          )
        : (await inBatches(marks, (text) => bench.created(text))).map(
            (draft: AnyRecord) => () => bench.act(draft, "submit"),
          )
      const replies = await Promise.all(submits.map((submit) => submit()))
      const numbers = new Set<unknown>()
      for (const reply of replies) {
        expectSaved(reply)
        const { number } = recordOf(reply)
        expectRule(
          reply,
          typeof number === "string" && !numbers.has(number),
          "номер, якого немає в жодного з одночасних документів",
        )
        numbers.add(number)
      }
    },
  },
  {
    id: "numbering.year",
    title:
      "лічильник — свій на компанію й рік дати документа; зайнятий номер сервер пропускає",
    norm: "ADR-0058",
    needs: Object.values(NUMBERING_ENDPOINTS),
    async run(bench) {
      const { session } = bench
      // Два століття з однаковими двома цифрами року: перші номери обох років збіглися б.
      const mark = bench.mark().slice(-6)
      const template = `${OWN_TEMPLATE}${mark}-{YY}-{##}`
      await withSeries(
        bench,
        { template, resetYearly: true },
        async (series) => {
          const year = freeYear(await countersOf(session, series))
          const numberOn = async (date: CalendarDate, value: number) => {
            const record = await datedOn(bench, date)
            const seen = await bench.one(record.id)
            expectStatus(seen, 200)
            const expected = formatDocumentNumber(template, { date, value })
            expectRule(
              seen,
              recordOf(seen).number === expected,
              `number "${String(expected)}" на дату ${date}`,
            )
          }
          await numberOn(`${String(year)}-05-10`, 1)
          await numberOn(`${String(year + CENTURY)}-05-10`, 2)
          // Документи іншої компанії того самого року номерів цієї не беруть.
          for (const day of ["01", "02"])
            await datedOn(bench, `${String(year)}-06-${day}`, south)
          await numberOn(`${String(year)}-06-10`, 2 + 1)
        },
      )
    },
  },
  {
    id: "numbering.template",
    title:
      "шаблон серії: хибний — 422 з кодом, стара версія — 409, без права — 403, чужа компанія — 404",
    norm: "ADR-0058",
    needs: Object.values(NUMBERING_ENDPOINTS),
    async run(bench) {
      const { session } = bench
      const series = await seriesOf(session, bench.probe.resource)
      await keepingSeries(bench, series, async () => {
        for (const [changes, code] of BAD_TEMPLATES)
          expectFieldError(
            await changeSeries(session, series, {
              resetYearly: false,
              perBranch: false,
              ...changes,
            }),
            "template",
            code,
          )
      })
      const stale = { ...series, version: series.version + 1 }
      const { template } = series
      expectError(await changeSeries(session, stale, { template }), "conflict")
      expectError(
        await changeSeries(session, stale, { template }, { person: "viewer" }),
        "forbidden",
      )
      expectError(
        await changeSeries(session, stale, { template }, south),
        "not_found",
      )
      expectError(
        await askTeam(session, NUMBERING_ENDPOINTS.seriesOne, {
          ...south,
          params: { id: series.id },
        }),
        "not_found",
      )
      for (const [endpoint, filter] of [
        [NUMBERING_ENDPOINTS.series, { id: series.id }],
        [NUMBERING_ENDPOINTS.counters, { series: series.id }],
      ] as const) {
        const reply = await askTeam(session, endpoint, {
          ...south,
          query: query(filter),
        })
        expectStatus(reply, 200)
        expectRule(
          reply,
          (reply.body as { total: number }).total === 0,
          `порожній список: серія ${series.id} — іншої компанії`,
        )
      }
    },
  },
] as const satisfies readonly ResourceScenario[]
