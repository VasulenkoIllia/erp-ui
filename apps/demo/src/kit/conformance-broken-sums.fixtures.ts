import {
  accepting,
  at,
  done,
  edit,
  inCompany,
  recode,
  rows,
  swap,
  type Row,
} from "./conformance-broken-answers.fixtures"
import {
  instead,
  refusal,
  withCompany,
  type Breakage,
  type Flaws,
  type MockScenarioId,
} from "./conformance-broken.fixtures"

/** Вади в номерах, сумах, курсах і валютах. */

const conflict = () => refusal(409, "conflict")

/** Номер із таким кінцем сервер віддає з іншим: лічильник рахує не так. */
const renumbered = (from: string, to: string) =>
  edit("GET /quotes/*", (quote) => ({
    ...quote,
    number: String(quote.number).replace(new RegExp(`${from}$`), to),
  }))

const NUMBER_FLAWS = {
  "numbering.next": [
    [
      edit("GET /quotes/*", (quote) => ({ ...quote, number: "ПР-1" })),
      "шаблон ",
    ],
    // Номер дано, а лічильник стоїть: наступний документ отримає той самий.
    [
      edit("GET /numbering-counters", (page) => ({
        ...page,
        data: rows(page.data).map((counter) => ({ ...counter, value: 1 })),
      })),
      "нове значення лічильника",
    ],
  ],
  "numbering.concurrent": [
    [
      edit("POST /quotes/*/submit", (quote) => ({ ...quote, number: "ПР-1" })),
      "номер, якого немає в жодного з одночасних документів",
    ],
  ],
  "numbering.year": [
    // Рік чужий для лічильника: перший документ року отримав не одиницю.
    [renumbered("-01", "-57"), '-01" на дату'],
    // Зайнятий номер видано вдруге.
    [renumbered("-02", "-01"), '-02" на дату'],
    // Лічильник один на всі компанії: документи іншої забирають номери цієї.
    [withCompany("south", "north"), '-03" на дату'],
  ],
  "numbering.template": [
    [
      accepting("PATCH /numbering-series/*", "template", {
        template: "Д-{####}",
        resetYearly: false,
        perBranch: false,
      }),
      '"template": "required"',
    ],
    [
      accepting(
        "PATCH /numbering-series/*",
        "template",
        { resetYearly: false },
        ({ body }) => body.template === "Д-{####}",
      ),
      '"template": "year_required"',
    ],
    [
      swap("PATCH /numbering-series/*", 409, () => refusal(422, "validation")),
      "очікували 409 conflict",
    ],
    [
      swap("PATCH /numbering-series/*", 403, conflict),
      "очікували 403 forbidden",
    ],
    [
      inCompany("GET /numbering-series", "south", "north"),
      "GET /numbering-series?",
    ],
    [
      inCompany("GET /numbering-counters", "south", "north"),
      "порожній список: серія",
    ],
    [
      inCompany("PATCH /numbering-series/*", "south", "north"),
      "очікували 404 not_found",
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

const FORGED_SUM = 7_777_777
const minusOne = (quote: Row): Row => ({
  ...quote,
  total: Number(quote.total) - 1,
})

/** Суми з тіла зміни потрапили в документ: видно в картці. */
function keptForgedSum(): Breakage {
  let isForged = false
  const forged = edit("GET /quotes/*", (quote) => ({
    ...quote,
    total: FORGED_SUM,
  }))
  return (sent, next) => {
    if (sent.method === "PATCH" && sent.body.total === FORGED_SUM)
      isForged = true
    return isForged ? forged(sent, next) : next()
  }
}

const TOTAL_FLAWS = {
  "totals.lines": [
    [
      edit(
        "POST /quotes",
        minusOne,
        ({ body }) => rows(body.lines)[0]?.id === "half",
      ),
      "половина копійки — вгору",
    ],
    // ПДВ пораховано від підсумку: на трьох рядках по 0,33 губиться копійка.
    [
      edit("POST /quotes", minusOne, ({ body }) =>
        rows(body.lines).every(({ price }) => price === "0.33"),
      ),
      "ПДВ округлюється в кожному рядку",
    ],
    [
      edit("GET /quotes/*", (quote) => ({
        ...quote,
        lines: rows(quote.lines).map(({ totals, ...line }) => ({
          ...line,
          ...(totals ? { totals: { ...(totals as Row), total: 1 } } : {}),
        })),
      })),
      "суми рядка 0",
    ],
  ],
  "totals.server": [
    [
      edit(
        "POST /quotes",
        (quote) => ({ ...quote, total: FORGED_SUM }),
        ({ body }) => body.total === FORGED_SUM,
      ),
      "сума з тіла: total",
    ],
    [keptForgedSum(), "сума з тіла зміни: total"],
  ],
  "totals.change": [
    [
      edit(
        "PATCH /quotes/*",
        (quote) => ({ ...quote, total: Number(quote.total) + 1 }),
        ({ body }) => "discountPercent" in body,
      ),
      "знижка документа: total",
    ],
    [
      edit("PATCH /quotes/*", minusOne, ({ body }) => "clientName" in body),
      "після зміни назви: total",
    ],
  ],
  "totals.refused": [
    [
      accepting("POST /quotes", "lines.0.quantity", ({ lines }) => ({
        lines: rows(lines).map((line) => ({ ...line, quantity: "1" })),
      })),
      '"lines.0.quantity": "positive"',
    ],
    [
      accepting("POST /quotes", "lines.1.name", ({ lines }) => ({
        lines: rows(lines).map((line) => ({ ...line, name: "Товар" })),
      })),
      '"lines.1.name": "required"',
    ],
    // Правило є лише в створенні.
    [
      accepting("PATCH /quotes/*", "lines.0.quantity", ({ lines }) => ({
        lines: rows(lines).map((line) => ({ ...line, quantity: "1" })),
      })),
      '"lines.0.quantity": "positive"',
    ],
    // Знижку, більшу за рядок, обрізано мовчки.
    [
      accepting("POST /quotes", "discountAmount", { discountAmount: 1_000 }),
      '"discountAmount": "discount_exceeds"',
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

const withExchange =
  (change: (exchange: Row, record: Row) => Row) =>
  (record: Row): Row =>
    record.exchange
      ? { ...record, exchange: change(record.exchange as Row, record) }
      : record

const EXCHANGE_FLAWS = {
  "exchange.rate": [
    // Курс попередньої дати видано за курс дати документа.
    [
      edit(
        "POST /sales-invoices",
        withExchange((exchange, { date }) => ({ ...exchange, rateDate: date })),
      ),
      "останній попередній курс: курс 27.123456",
    ],
    // Курс узято з таблиці іншої компанії.
    [
      edit(
        "POST /sales-invoices",
        withExchange((exchange, { date }) => ({
          ...exchange,
          rate: 88.5,
          rateDate: date,
        })),
      ),
      "останній попередній курс: курс 27.123456",
    ],
    // Єна без копійок: суму поділено на сто, як у долара.
    [
      edit(
        "POST /sales-invoices",
        withExchange((exchange) => ({
          ...exchange,
          baseTotal: Math.round(Number(exchange.baseTotal) / 100),
        })),
        ({ body }) => body.currency === "JPY",
      ),
      "останній попередній курс: курс 27.123456",
    ],
    [
      edit(
        "POST /sales-invoices",
        (invoice) => ({
          ...invoice,
          exchange: {
            baseCurrency: "UAH",
            rate: 1,
            rateDate: "2025-03-10",
            baseTotal: invoice.total,
          },
        }),
        ({ body }) => body.currency === "UAH",
      ),
      "`exchange: null` у базовій валюті",
    ],
  ],
  "exchange.fixed": [
    [
      edit(
        "GET /sales-invoices/*",
        withExchange((exchange) => ({ ...exchange, rate: 31.75 })),
      ),
      "курс після зміни таблиці: курс 28.25",
    ],
    [
      edit(
        "POST /sales-invoices/*/reverse",
        withExchange((exchange) => ({
          ...exchange,
          baseTotal: -Number(exchange.baseTotal),
        })),
      ),
      "курс сторно — першого документа",
    ],
  ],
  "exchange.none": [
    [
      swap("POST /sales-invoices/*/submit", 200, () =>
        refusal(422, "validation"),
      ),
      "очікували 200 чи 201",
    ],
    [
      edit(
        "GET /sales-invoices/*",
        withExchange((exchange) => ({ ...exchange, baseTotal: 0 })),
      ),
      "з порожніми rate, rateDate і baseTotal",
    ],
  ],
  "rates.currency": [
    [
      accepting("POST /currencies", "code", { code: "NOK" }),
      '"code": "duplicate"',
    ],
    [recode("POST /currencies", "code", "required"), '"code": "duplicate"'],
    [
      instead(
        (sent, { status }) => status >= 400 && at("DELETE /currencies/*")(sent),
        done,
      ),
      "валюта лишається в старих",
    ],
    [
      edit("PATCH /currencies/*", (currency) => ({
        ...currency,
        active: true,
      })),
      "active: false",
    ],
  ],
  "rates.rate": [
    [
      accepting("POST /exchange-rates", "date", { date: "2001-01-01" }),
      '"date": "duplicate"',
    ],
    [
      edit(
        "POST /exchange-rates",
        (rate) => ({ ...rate, source: "nbu" }),
        ({ body }) => body.source === "nbu",
      ),
      'source "manual"',
    ],
    [recode("POST /exchange-rates", "rate", "too_small"), '"rate": "invalid"'],
    [
      edit("GET /currencies", (page) => ({
        ...page,
        data: rows(page.data).map((currency) => ({
          ...currency,
          latestRate: 1,
        })),
      })),
      "latestRate 45 на",
    ],
  ],
  "rates.rights": [
    [
      swap("POST /exchange-rates", 403, () => refusal(422, "validation")),
      "POST /exchange-rates: очікували 403 forbidden",
    ],
    [
      swap("PATCH /currencies/*", 403, conflict),
      "очікували 403 forbidden, сервер відповів 409",
    ],
    [
      inCompany("GET /exchange-rates/*", "south", "north"),
      "очікували 404 not_found, сервер відповів 200",
    ],
    // Список таблиці — спільний для всіх компаній.
    [
      inCompany("GET /exchange-rates", "south", "north"),
      "порожню добірку: exchange-rates:",
    ],
    [
      inCompany("GET /currencies", "south", "north"),
      "порожню добірку: currencies:",
    ],
    [
      swap("DELETE /exchange-rates/*", 404, done),
      "очікували 404 not_found, сервер відповів 204",
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

export const SUM_FLAWS = { ...NUMBER_FLAWS, ...TOTAL_FLAWS, ...EXCHANGE_FLAWS }
