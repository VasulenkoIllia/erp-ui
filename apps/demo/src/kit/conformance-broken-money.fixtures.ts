import {
  accepting,
  allSucceeded,
  answering,
  at,
  done,
  edit,
  failedAs,
  north,
  inCompany,
  repeating,
  rows,
  swap,
  type Row,
} from "./conformance-broken-answers.fixtures"
import {
  json,
  refusal,
  type Breakage,
  type Flaws,
  type MockScenarioId,
} from "./conformance-broken.fixtures"

/** Вади в закритому періоді, оплатах і кредит-нотах. */

const LOCK = "/period-lock/current"
const EXCEPTIONS = "/period-lock-exceptions"
const conflict = () => refusal(409, "conflict")
const unmarked = (record: Row) => ({ ...record, deniedActions: undefined })
const inOpenPeriod = { date: "2024-03-10" }

/** Виняток однієї людини відкрив період усім. */
function openForAll(): Breakage {
  let isOpen = false
  const accepts = accepting("POST /sales-invoices", "date", inOpenPeriod)
  return async (sent, next) => {
    const response = await (isOpen ? accepts(sent, next) : next())
    if (at(`POST ${EXCEPTIONS}`)(sent) && response.ok) isOpen = true
    return response
  }
}

/** Дату закриття одну на всі компанії: відповідь «Південь» — з «Північ». */
const sharedLock: Breakage = (sent, next) => {
  if (!at(`GET ${LOCK}`)(sent)) return next()
  const headers = new Headers(sent.headers)
  headers.forEach((value, name) => {
    if (value === "south") headers.set(name, "north")
  })
  return next({ headers })
}

const PERIOD_FLAWS = {
  "period.lock": [
    [swap(`PATCH ${LOCK}`, 403, conflict), "очікували 403 forbidden"],
    [
      accepting(`PATCH ${LOCK}`, "lockedThrough", { lockedThrough: null }),
      '"lockedThrough": "future"',
    ],
    [
      swap(`PATCH ${LOCK}`, 409, () =>
        json({ id: "current", version: 9, lockedThrough: "2000-06-30" }),
      ),
      "очікували 409 conflict",
    ],
    [
      accepting(`PATCH ${LOCK}`, "reason", { reason: "Помилка" }),
      '"reason": "required"',
    ],
  ],
  "period.exceptions": [
    [
      swap(`POST ${EXCEPTIONS}`, 403, () => refusal(422, "validation")),
      "очікували 403 forbidden",
    ],
    [
      accepting(
        `POST ${EXCEPTIONS}`,
        "userId",
        { userId: "manager" },
        ({ body }) => body.userId === "",
      ),
      '"userId": "required"',
    ],
    // Людину іншої компанії прийнято.
    [
      accepting(
        `POST ${EXCEPTIONS}`,
        "userId",
        { userId: "manager" },
        ({ body }) => body.userId === "stranger",
      ),
      '"userId": "not_found"',
    ],
    [
      accepting(`POST ${EXCEPTIONS}`, "until", () => ({
        until: new Date(Date.now() + 3_600_000).toISOString(),
      })),
      '"until": "invalid"',
    ],
    [inCompany(`GET ${EXCEPTIONS}`, "south", "north"), "в іншій компанії"],
    [swap(`DELETE ${EXCEPTIONS}/*`, 404, done), "очікували 404 not_found"],
  ],
  "period.document": [
    [
      accepting("POST /sales-invoices", "date", inOpenPeriod),
      'POST /sales-invoices: очікували 422 validation, fieldErrors: { "date": "period_locked" }',
    ],
    [
      accepting("PATCH /sales-invoices/*", "date", inOpenPeriod),
      '"date": "period_locked"',
    ],
    [
      edit("GET /sales-invoices/*", unmarked),
      'deniedActions: update, delete, submit = "period_locked"',
    ],
    [
      swap("DELETE /sales-invoices/*", 403, done),
      "очікували 403 forbidden, сервер відповів 204",
    ],
    [
      edit("GET /sales-invoices/*", ({ deniedActions, ...invoice }) => ({
        ...invoice,
        deniedActions: {
          ...(deniedActions as Row),
          ...(invoice.docStatus === "submitted"
            ? { reverse: "period_locked" }
            : {}),
        },
      })),
      "сторно без заборони",
    ],
    [
      edit("POST /sales-invoices/*/reverse", (reversal) => ({
        ...reversal,
        date: "2000-06-30",
      })),
      "дату сторно у відкритому періоді",
    ],
  ],
  "period.bulk": [
    [
      edit("GET /jobs/*", failedAs("period_locked", "forbidden")),
      'невдачу "period_locked"',
    ],
    [edit("GET /jobs/*", allSucceeded), "вдалося 0, не вдалося 1"],
  ],
  "period.exception": [
    [openForAll(), '"date": "period_locked"'],
    [
      edit("GET /audit-events", (page) => ({ ...page, data: [], total: 0 })),
      "подію period_lock.exception_used",
    ],
  ],
  "period.company": [[sharedLock, "lockedThrough іншої компанії без змін"]],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

/** Ключ повтору сервер не читає: кожен запит для нього — нова оплата. */
const withoutRequestKey: Breakage = (sent, next) =>
  at("POST /sales-payments")(sent)
    ? next({ body: { ...sent.body, requestId: crypto.randomUUID() } })
    : next()

/** Оплату, більшу за борг, прийнято: зайве сервер відкинув мовчки. */
const withinDebt = ({ amount, allocations }: Row): Row => ({
  amount: Number(amount) - 1,
  allocations: rows(allocations).map((allocation) => ({
    ...allocation,
    amount: Number(allocation.amount) - 1,
  })),
})

/** Рахунок сервер шукає лише за `id`: чий він, не дивиться. */
function payingForAnyone(): Breakage {
  const clients = new Map<unknown, unknown>()
  const accepts = accepting(
    "POST /sales-payments",
    "allocations.0.invoiceId",
    ({ allocations }) => ({
      clientId: clients.get(rows(allocations)[0]?.invoiceId),
    }),
  )
  return async (sent, next) => {
    const response = await accepts(sent, next)
    if (at("POST /sales-invoices/*/submit")(sent) && response.ok) {
      const invoice = (await response.clone().json()) as Row
      clients.set(invoice.id, invoice.clientId)
    }
    return response
  }
}

const isPayment = at("POST /sales-payments")

/** Компанії рахунку сервер не звірив: оплату прийнято, ніби рахунок свій. */
function anyInvoice(): Breakage {
  const isIssued = at("POST /sales-invoices/*/submit")
  let own = ""
  const accept = accepting(
    "POST /sales-payments",
    "allocations.0.invoiceId",
    ({ allocations }) => ({
      allocations: rows(allocations).map((item) => ({
        ...item,
        invoiceId: own,
      })),
    }),
  )
  return async (sent, next) => {
    const response = await accept(sent, next)
    if (isIssued(sent) && north(sent) && response.ok)
      own = String(((await response.clone().json()) as Row).id)
    return response
  }
}

/** Ключ повтору один на всі компанії: інша отримує першу оплату з клієнтом і сумою. */
function sharedRequestKey(): Breakage {
  const paid = new Map<unknown, string>()
  return async (sent, next) => {
    const { requestId } = sent.body
    const known = isPayment(sent) ? paid.get(requestId) : undefined
    if (known) return new Response(known, { status: 201 })
    const response = await next()
    if (isPayment(sent) && response.ok)
      paid.set(requestId, await response.clone().text())
    return response
  }
}

const SETTLEMENT_FLAWS = {
  "payments.debt": [
    [
      accepting("POST /sales-payments", "allocations.0.amount", withinDebt),
      '"allocations.0.amount": "exceeds_debt"',
    ],
    [
      accepting("POST /sales-payments", "amount", ({ allocations }) => ({
        amount: rows(allocations)[0]?.amount,
      })),
      '"amount": "not_allocated"',
    ],
    // Клієнта рахунку зі стороною оплати не звірено.
    [payingForAnyone(), '"allocations.0.invoiceId": "invoice_unavailable"'],
  ],
  "payments.credited": [
    [
      accepting("POST /sales-payments", "allocations.0.amount", withinDebt),
      '"allocations.0.amount": "exceeds_debt"',
    ],
    [
      edit("GET /sales-invoices/*", (invoice) => ({
        ...invoice,
        status: invoice.status === "paid" ? "issued" : invoice.status,
      })),
      "решту повернула кредит-нота",
    ],
  ],
  "payments.company": [
    [anyInvoice(), '"allocations.0.invoiceId": "invoice_unavailable"'],
    [sharedRequestKey(), "нову оплату своєї компанії"],
  ],
  "payments.status": [
    [
      edit("GET /sales-invoices/*", (invoice) =>
        invoice.paidTotal === 1 ? { ...invoice, status: "paid" } : invoice,
      ),
      "paidTotal 1",
    ],
    [
      edit("GET /sales-invoices/*", (invoice) => ({
        ...invoice,
        status: invoice.status === "paid" ? "issued" : invoice.status,
      })),
      'статус "paid"',
    ],
    [
      edit("GET /sales-invoices/*", unmarked),
      'deniedActions.cancel = "has_payments"',
    ],
  ],
  "payments.repeat": [
    [withoutRequestKey, "очікували 200 чи 201"],
    [
      edit("POST /sales-payments", (payment) => ({
        ...payment,
        id: crypto.randomUUID(),
      })),
      "ту саму оплату з тим самим `id`",
    ],
    [
      edit("GET /sales-payments", (page) => ({ ...page, total: 2 })),
      "одну оплату клієнта",
    ],
    [repeating("POST /sales-payments", 409), "очікували 409 request_id_reused"],
  ],
  "payments.concurrent": [
    [repeating("POST /sales-payments", 409, 422), "відмову: борг уже сплачено"],
    [
      edit("GET /sales-invoices/*", (invoice) => ({
        ...invoice,
        paidTotal: Number(invoice.paidTotal) * 2,
      })),
      "очікували paidTotal",
    ],
  ],
  "credits.limit": [
    [
      accepting("PATCH /sales-credit-notes/*", "lines.0.quantity", {
        lines: undefined,
      }),
      '"lines.0.quantity": "exceeds_invoice"',
    ],
    [
      repeating("POST /sales-credit-notes/*/submit", 403, 409, 422),
      "частину рядків уже повернула інша кредит-нота",
    ],
    // Частку рахунку округлено окремо: разом кредит-ноти на копійку більші за нього.
    [
      edit("POST /sales-credit-notes/*/submit", (note) => ({
        ...note,
        total: Number(note.total) + 1,
      })),
      "разом — рівно сума рахунку",
    ],
    [
      edit("GET /sales-invoices/*", (invoice) => ({
        ...invoice,
        creditedTotal: 0,
      })),
      "очікували creditedTotal",
    ],
  ],
  "credits.concurrent": [
    [
      answering(
        "POST /sales-credit-notes/*/submit",
        "POST /sales-invoices/*/creditNote",
        [403, 409, 422],
      ),
      "рахунок уже повернула перша кредит-нота",
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

export const MONEY_FLAWS = { ...PERIOD_FLAWS, ...SETTLEMENT_FLAWS }
