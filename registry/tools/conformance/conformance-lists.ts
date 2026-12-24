/**
 * Список ресурсу (ADR-0002, ADR-0111, ADR-0126): пошук, фільтри, сортування, сторінки й краї, на яких
 * сервер відмовляє, а не вгадує. Записи сценарію знаходяться серед решти за унікальним текстом (`q`).
 */
import { DEFAULT_PER_PAGE, MAX_PER_PAGE } from "@/lib/api"
import { FIELD_ERROR_CODES } from "@/lib/api-errors"

import {
  ConformanceSkip,
  expectFieldError,
  expectRule,
  expectStatus,
  inBatches,
  listOf,
  type Reply,
} from "./conformance-http"
import {
  query,
  type ResourceBench,
  type ResourceScenario,
} from "./conformance-scenario"

/** Поле, якого не має жоден ресурс. */
const UNKNOWN_FIELD = "conformanceUnknownField"
/**
 * Порядок, що ловить сортування за кодами символів: там велика «Б» стоїть перед малою «а», а «і» — після
 * «я».
 */
const ALPHABET = ["а", "Б", "і", "я"] as const
/** Числа, які як текст стоять в іншому порядку: `"100" < "20" < "9"`. */
const NUMBERS = [9, 20, 100] as const

const sameItems = (left: readonly unknown[], right: readonly unknown[]) =>
  left.length === right.length &&
  left.every((item, index) => item === right[index])

const sameSet = (left: readonly unknown[], right: readonly unknown[]) =>
  sameItems([...left].map(String).sort(), [...right].map(String).sort())

/** Записи з текстами `<мітка> <суфікс>`: повертає мітку й тексти. */
async function seeded(
  bench: ResourceBench,
  suffixes: readonly string[],
  extra: (index: number) => Record<string, unknown> = () => ({}),
) {
  const mark = bench.mark()
  const texts = suffixes.map((suffix) => `${mark} ${suffix}`)
  const ids: string[] = []
  // По черзі: порядок створення не збігається з порядком сортування.
  for (const [index, text] of [...texts.entries()].reverse())
    ids.unshift((await bench.created(text, extra(index))).id)
  return { mark, texts, ids }
}

async function expectRows(
  bench: ResourceBench,
  params: Parameters<typeof query>[0],
  expected: readonly string[],
  same: typeof sameItems = sameSet,
): Promise<void> {
  const reply = await bench.list(query(params))
  expectStatus(reply, 200)
  const { data, total } = listOf(reply)
  const got = data.map((row) => row[bench.probe.textField])
  expectRule(
    reply,
    same(got, expected) && total === expected.length,
    `рядки ${JSON.stringify(expected)} і total ${String(expected.length)}`,
  )
}

/** Кожен запит має отримати 422 з кодом біля параметра. */
async function expectRefused(
  bench: ResourceBench,
  cases: readonly (readonly [search: string, field: string, code: string])[],
): Promise<void> {
  for (const [search, field, code] of cases)
    expectFieldError(await bench.list(search), field, code)
}

export const LIST_SCENARIOS = [
  {
    id: "lists.page-default",
    title: `без параметрів — перша сторінка до ${String(DEFAULT_PER_PAGE)} записів`,
    norm: "ADR-0002",
    async run(bench) {
      const mark = bench.mark()
      const numbers = Array.from(
        { length: DEFAULT_PER_PAGE + 1 },
        (_, index) => index,
      )
      await inBatches(numbers, (number) =>
        bench.created(`${mark} ${String(number)}`),
      )
      const reply = await bench.list(query({ q: mark }))
      expectStatus(reply, 200)
      const { data, total } = listOf(reply)
      expectRule(
        reply,
        data.length === DEFAULT_PER_PAGE && total === numbers.length,
        `${String(DEFAULT_PER_PAGE)} рядків і total ${String(numbers.length)}`,
      )
    },
  },
  {
    id: "lists.search",
    title: "`q` шукає підрядок без урахування регістру",
    norm: "ADR-0111",
    async run(bench) {
      const { mark, texts } = await seeded(bench, ["Один", "Два"])
      const [one = ""] = texts
      // Регістр різний в обох: і велика літера в записі, і велика в запиті.
      await expectRows(bench, { q: `${mark} один` }, [one])
      await expectRows(bench, { q: mark.toUpperCase() }, texts)
      // Без першої й останньої літери: пошук за початком слова чи цілим словом цього не знайде.
      await expectRows(bench, { q: mark.slice(1, -1) }, texts)
    },
  },
  {
    id: "lists.filter",
    title: "фільтр: рівність, повтор ключа — «одне з», `_ne`, добірка за `id`",
    norm: "ADR-0002",
    async run(bench) {
      // «один два» містить «один»: рівність — не пошук підрядка.
      const { mark, texts, ids } = await seeded(bench, [
        "один",
        "один два",
        "три",
      ])
      const { textField } = bench.probe
      const [one = "", two = "", three = ""] = texts
      await expectRows(bench, { [textField]: one }, [one])
      await expectRows(bench, { [textField]: [one, three] }, [one, three])
      await expectRows(bench, { q: mark, [`${textField}_ne`]: one }, [
        two,
        three,
      ])
      await expectRows(bench, { id: ids.slice(0, 2) }, [one, two])
    },
  },
  {
    id: "lists.range",
    title: "фільтр діапазону: `_gte`, `_gt`, `_lte`, `_lt`",
    norm: "ADR-0002",
    missing: ({ numberField }) =>
      numberField ? undefined : "опис ресурсу не має `numberField`",
    async run(bench) {
      const field = bench.probe.numberField ?? ""
      const { mark, texts } = await seeded(
        bench,
        NUMBERS.map((value) => `№${String(value)}`),
        (index) => ({ [field]: NUMBERS[index] }),
      )
      const [nine = "", twenty = "", hundred = ""] = texts
      await expectRows(bench, { q: mark, [`${field}_gte`]: 20 }, [
        twenty,
        hundred,
      ])
      await expectRows(bench, { q: mark, [`${field}_gt`]: 20 }, [hundred])
      await expectRows(bench, { q: mark, [`${field}_lte`]: 20 }, [nine, twenty])
      await expectRows(bench, { q: mark, [`${field}_lt`]: 20 }, [nine])
    },
  },
  {
    id: "lists.sums",
    title: "`sumOf` — сума за всім фільтром, а не за сторінкою",
    norm: "ADR-0100",
    missing: ({ numberField }) =>
      numberField ? undefined : "опис ресурсу не має `numberField`",
    async run(bench) {
      const field = bench.probe.numberField ?? ""
      const { mark } = await seeded(
        bench,
        NUMBERS.map((value) => `№${String(value)}`),
        (index) => ({ [field]: NUMBERS[index] }),
      )
      const reply = await bench.list(
        query({ q: mark, sumOf: field, perPage: 1 }),
      )
      expectStatus(reply, 200)
      const { sums } = listOf(reply)
      // Сервер без сум параметр пропускає (ADR-0100): це дозволено, але у звіті має бути видно.
      if (!sums) throw new ConformanceSkip("сервер сум не рахує: `sums` немає")
      const expected = NUMBERS.reduce((sum, value) => sum + value, 0)
      expectRule(
        reply,
        sums[field] === expected,
        `sums.${field} = ${String(expected)}`,
      )
    },
  },
  {
    id: "lists.sort",
    title: "сортування за абеткою мови компанії, а не за кодами символів",
    norm: "ADR-0111",
    async run(bench) {
      const { mark, texts } = await seeded(bench, ALPHABET)
      const { textField } = bench.probe
      await expectRows(bench, { q: mark, sort: textField }, texts, sameItems)
      await expectRows(
        bench,
        { q: mark, sort: `-${textField}` },
        [...texts].reverse(),
        sameItems,
      )
    },
  },
  {
    id: "lists.sort-empty",
    title: "порожнє значення — останнє за зростанням і перше за спаданням",
    norm: "ADR-0111",
    missing: ({ nullableField }) =>
      nullableField ? undefined : "опис ресурсу не має `nullableField`",
    async run(bench) {
      const { name = "", value } = bench.probe.nullableField ?? {}
      const { mark, texts } = await seeded(
        bench,
        ["порожнє", "заповнене"],
        (index) => ({ [name]: index === 0 ? null : value }),
      )
      const [empty = "", filled = ""] = texts
      await expectRows(
        bench,
        { q: mark, sort: name },
        [filled, empty],
        sameItems,
      )
      await expectRows(
        bench,
        { q: mark, sort: `-${name}` },
        [empty, filled],
        sameItems,
      )
    },
  },
  {
    id: "lists.pages",
    title: "сторінки не перетинаються, `total` — за всім фільтром",
    norm: "ADR-0002",
    async run(bench) {
      const { mark, texts } = await seeded(bench, ["а", "б", "в"])
      const page = async (number: number): Promise<Reply> => {
        const reply = await bench.list(
          query({
            q: mark,
            sort: bench.probe.textField,
            page: number,
            perPage: 2,
          }),
        )
        expectStatus(reply, 200)
        expectRule(reply, listOf(reply).total === texts.length, "total 3")
        return reply
      }
      const rows = (reply: Reply) =>
        listOf(reply).data.map((row) => row[bench.probe.textField])
      const [first, second, beyond] = [
        await page(1),
        await page(2),
        await page(9),
      ]
      expectRule(first, sameItems(rows(first), texts.slice(0, 2)), "рядки 1–2")
      expectRule(second, sameItems(rows(second), texts.slice(2)), "рядок 3")
      expectRule(beyond, rows(beyond).length === 0, "порожню сторінку")
    },
  },
  {
    id: "lists.page-limits",
    title: "завелика, нульова чи хибна сторінка — 422 біля параметра",
    norm: "ADR-0126",
    async run(bench) {
      const { invalid, tooLarge, tooSmall } = FIELD_ERROR_CODES
      expectStatus(await bench.list(query({ perPage: MAX_PER_PAGE })), 200)
      await expectRefused(bench, [
        [query({ perPage: MAX_PER_PAGE + 1 }), "perPage", tooLarge],
        ["perPage=0", "perPage", tooSmall],
        ["perPage=abc", "perPage", invalid],
        ["page=0", "page", tooSmall],
        ["page=-1", "page", tooSmall],
        ["page=abc", "page", invalid],
        ["page=1.5", "page", invalid],
      ])
    },
  },
  {
    id: "lists.unknown-field",
    title:
      "фільтр, сортування чи сума за невідомим полем — 422 `unknown_field`",
    norm: "ADR-0111",
    async run(bench) {
      const { unknownField } = FIELD_ERROR_CODES
      const { numberField } = bench.probe
      await expectRefused(bench, [
        [query({ [UNKNOWN_FIELD]: 1 }), UNKNOWN_FIELD, unknownField],
        [
          query({ [`${UNKNOWN_FIELD}_gte`]: 1 }),
          `${UNKNOWN_FIELD}_gte`,
          unknownField,
        ],
        [query({ sort: `-${UNKNOWN_FIELD}` }), "sort", unknownField],
      ])
      // Сервер без сум параметр пропускає (ADR-0100); той, що рахує хоч якісь, — відмовляє.
      const isCounting = async (field: string) => {
        const reply = await bench.list(query({ sumOf: field }))
        return reply.status !== 200 || Boolean(listOf(reply).sums)
      }
      if (
        (numberField && (await isCounting(numberField))) ||
        (await isCounting(UNKNOWN_FIELD))
      )
        await expectRefused(bench, [
          [query({ sumOf: UNKNOWN_FIELD }), "sumOf", unknownField],
        ])
    },
  },
] as const satisfies readonly ResourceScenario[]
