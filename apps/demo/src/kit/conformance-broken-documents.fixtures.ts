import {
  accepting,
  answering,
  at,
  done,
  edit,
  forbidden,
  implying,
  inCompany,
  north,
  repeating,
  rows,
  swap,
  type Row,
} from "./conformance-broken-answers.fixtures"
import {
  json,
  refusal,
  withBody,
  type Breakage,
  type Flaws,
  type MockScenarioId,
} from "./conformance-broken.fixtures"

/** Вади в діях документа, зв'язках документів і посиланнях на записи іншої компанії. */

const INVOICES = "sales-invoices"
const PAYMENTS = "sales-payments"
const isForged = ({ body }: { body: Row }) => body.number === "ПІДРОБКА-1"
const unmarked = (record: Row) => ({ ...record, deniedActions: undefined })
const conflict = () => refusal(409, "conflict")

/** Після видалення виправленої копії перша так і лишається зайнятою. */
function neverReleased(): Breakage {
  let isRemoved = false
  return async (sent, next) => {
    if (sent.method === "DELETE") isRemoved = true
    return isRemoved && at("POST /quotes/*/amend")(sent)
      ? refusal(403, "forbidden")
      : next()
  }
}

const ACTION_FLAWS = {
  "documents.new": [
    [
      edit(
        "POST /quotes",
        (quote) => ({ ...quote, docStatus: "submitted" }),
        isForged,
      ),
      'POST /quotes: очікували docStatus "draft", number null',
    ],
    [
      edit(
        "POST /quotes",
        (quote) => ({ ...quote, amendedFrom: "чужий" }),
        isForged,
      ),
      "порожнє `amendedFrom`",
    ],
    // Створення поля сервера відкинуло, а зміна — взяла.
    [
      edit("GET /quotes/*", (quote) => ({ ...quote, number: "ПІДРОБКА-1" })),
      'очікували docStatus "draft", number null',
    ],
    [
      edit(
        "POST /sales-payments",
        (payment) => ({ ...payment, number: "ПІДРОБКА-1" }),
        isForged,
      ),
      "проведений документ із номером серії",
      PAYMENTS,
    ],
  ],
  "documents.submit": [
    [
      edit("POST /quotes/*/submit", (quote) => ({ ...quote, number: null })),
      "номер і більша version",
    ],
    [edit("GET /quotes/*", unmarked), "позначки update та delete"],
    // Версію звірено раніше за стан: «Зберегти» покаже конфлікт, а не заборону.
    [
      swap("PATCH /quotes/*", 403, conflict),
      "очікували 403 forbidden, сервер відповів 409",
    ],
    [
      swap("DELETE /quotes/*", 403, done),
      "очікували 403 forbidden, сервер відповів 204",
    ],
  ],
  // Право звірено лише на одній дії графа.
  "documents.rights": [
    [
      answering("POST /quotes/*/submit", "POST /quotes"),
      "/submit: очікували 403 forbidden",
    ],
    [
      answering("POST /sales-invoices/*/reverse", "POST /sales-invoices"),
      "/reverse: очікували 403 forbidden",
      INVOICES,
    ],
    [
      edit("GET /quotes/*", (quote) => ({
        ...quote,
        version: Number(quote.version) + 1,
      })),
      "документ без змін після відмови",
    ],
  ],
  // Право на дію зведено до ширшого `update`, або дії не дано нікому, хто не власник.
  "documents.action-right": [
    [
      implying("quotes:update", "quotes:submit"),
      "/submit: очікували 403 forbidden",
    ],
    [
      implying("quotes:update", "quotes:cancel"),
      "/cancel: очікували 403 forbidden",
    ],
    [swap("POST /quotes/*/accept", 200, forbidden), "/accept: очікували 200"],
  ],
  "documents.checks": [
    [swap("POST /quotes/*/cancel", 403, conflict), "очікували 403 forbidden"],
    [
      inCompany("POST /quotes/*/cancel", "south", "north"),
      "очікували 404 not_found",
    ],
    [
      swap("POST /quotes/*/cancel", 409, () =>
        refusal(422, "transition_not_allowed"),
      ),
      "очікували 409 conflict",
    ],
    [
      accepting(
        "POST /quotes/*/cancel",
        "reason",
        { reason: "Помилка" },
        ({ body }) => body.reason === undefined,
      ),
      '"reason": "required"',
    ],
    [
      accepting(
        "POST /quotes/*/cancel",
        "reason",
        { reason: "Помилка" },
        ({ body }) => String(body.reason).startsWith("п"),
      ),
      '"reason": "too_long"',
    ],
    [
      withBody(
        ({ path }, { status }) => status === 422 && path.endsWith("/cancel"),
        (error) =>
          error.code === "transition_not_allowed"
            ? { ...error, code: "validation" }
            : error,
      ),
      "422 transition_not_allowed",
    ],
  ],
  "documents.cancel": [
    [
      edit("POST /quotes/*/cancel", (quote) => ({ ...quote, number: null })),
      "той самий номер",
    ],
    [swap("DELETE /quotes/*", 403, done), "очікували 403 forbidden"],
  ],
  "documents.amend": [
    [
      edit("POST /quotes/*/amend", (copy) => ({ ...copy, amendedFrom: null })),
      "нову чернетку без номера з amendedFrom",
    ],
    [
      edit("POST /quotes/*/amend", (copy) => ({ ...copy, total: 1 })),
      "рядки й total",
    ],
    [edit("GET /quotes/*", unmarked), 'deniedActions.amend = "amended"'],
    [repeating("POST /quotes/*/amend", 403), "очікували 403 forbidden"],
    [neverReleased(), "очікували 201"],
  ],
  "documents.reverse": [
    [
      edit("POST /sales-invoices/*/reverse", (reversal) => ({
        ...reversal,
        total: -Number(reversal.total),
      })),
      "total = -",
    ],
    [
      edit("POST /sales-invoices/*/reverse", (reversal) => ({
        ...reversal,
        date: "2025-03-10",
      })),
      "дату сторно — сьогодні",
    ],
    [
      edit("GET /sales-invoices/*", (invoice) => ({
        ...invoice,
        reversedBy: null,
      })),
      "reversedBy",
    ],
    [
      repeating("POST /sales-invoices/*/reverse", 403),
      "очікували 403 forbidden",
    ],
  ],
  "documents.concurrent": [
    [repeating("POST /quotes/*/submit", 403, 409, 422), "submit вже виконано"],
    [repeating("POST /quotes/*/amend", 403, 409), "amend вже виконано"],
    // Відмовив, але копію й друге замовлення встиг додати.
    [
      edit("GET /quotes", (page) => ({
        ...page,
        total: page.total === 2 ? 3 : page.total,
      })),
      "документів quotes після amend: 2",
    ],
    [
      edit("GET /orders", (page) => ({ ...page, total: 2 })),
      "документів orders після order: 1",
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

/** Право на дію дає сервер разом із правом на новий документ: роль отримує більше, ніж їй дали. */
const withOrderRight: Breakage = (sent, next) => {
  const { permissions } = sent.body as { permissions?: string[] }
  return sent.method === "POST" &&
    sent.path === "/roles" &&
    permissions?.includes("quotes:order")
    ? next({
        body: { ...sent.body, permissions: [...permissions, "orders:create"] },
      })
    : next()
}

/** Клієнта іншої компанії прийнято: посилання сервер не звірив, а взяв свого останнього клієнта. */
function anyClient(address: string): Breakage {
  let client: unknown
  const accepts = accepting(address, "clientId", () => ({ clientId: client }))
  const isNew = at("POST /organizations")
  return async (sent, next) => {
    const response = await accepts(sent, next)
    if (isNew(sent) && north(sent) && response.ok)
      client = ((await response.clone().json()) as Row).id
    return response
  }
}

/** Відмовив, а зміну зберіг. */
function changedAnyway(): Breakage {
  let isChanged = false
  const changed = edit("GET /sales-payments/*", (payment) => ({
    ...payment,
    reference: "Платіжка № 17",
  }))
  return (sent, next) => {
    if (sent.method === "PATCH") isChanged = true
    return isChanged ? changed(sent, next) : next()
  }
}

const inFlow = (change: (node: Row) => Row) => (flow: Row) => ({
  ...flow,
  documents: rows(flow.documents).map(change),
})

const LINK_FLAWS = {
  "documents.creates": [
    [
      edit("POST /quotes/*/order", (order) => ({ ...order, total: 1 })),
      "ті самі clientName і total",
    ],
    [
      edit("POST /quotes/*/order", (order) => ({
        ...order,
        lines: rows(order.lines).slice(1),
      })),
      "ті самі рядки, що в документі-підставі",
    ],
    [edit("GET /quotes/*", unmarked), 'deniedActions.order = "linked"'],
    [repeating("POST /quotes/*/order", 403), "очікували 403 forbidden"],
  ],
  "documents.creates-right": [
    [withOrderRight, "очікували 403 forbidden"],
    // Відмовляє всім, а не лише тому, хто не має права на новий документ.
    [swap("POST /quotes/*/order", 201, forbidden), "/order: очікували 201"],
  ],
  "documents.flow": [
    [
      inCompany("GET /quotes/*/flow", "south", "north"),
      "очікували 404 not_found",
    ],
    [
      swap("GET /quotes/*/flow", 403, () => json({ documents: [] })),
      "очікували 403 forbidden",
    ],
    [
      edit(
        "GET /quotes/*/flow",
        inFlow((node) => ({ ...node, links: [] })),
      ),
      "зв'язок basedOn orders:",
    ],
    [
      edit(
        "GET /quotes/*/flow",
        inFlow((node) => ({
          ...node,
          links: rows(node.links).filter(({ kind }) => kind !== "amendedFrom"),
        })),
      ),
      "зв'язок amendedFrom",
    ],
    [
      edit(
        "GET /quotes/*/flow",
        inFlow((node) =>
          node.access === "forbidden" ? { ...node, status: "draft" } : node,
        ),
      ),
      'access "forbidden" і лише номер',
    ],
    [
      edit(
        "GET /sales-payments/*/flow",
        inFlow((node) => ({ ...node, links: [] })),
      ),
      "зв'язок basedOn sales-payments:",
      PAYMENTS,
    ],
    [
      edit(
        "GET /sales-payments/*/flow",
        inFlow((node) =>
          node.access === "forbidden" ? { ...node, date: "2025-03-10" } : node,
        ),
      ),
      'access "forbidden" і лише номер',
      PAYMENTS,
    ],
  ],
  "documents.history": [
    [
      edit("GET /audit-events", (page) => ({
        ...page,
        data: rows(page.data).map((event) => ({ ...event, reason: undefined })),
      })),
      "з причиною",
    ],
  ],
  "documents.dates": [
    // Час відкинуто мовчки: дата документа залежала б від поясу того, хто її надіслав.
    [
      accepting("POST /quotes", "date", { date: "2025-03-10" }),
      '"date": "invalid"',
    ],
    // Правило є лише в створенні.
    [
      accepting("PATCH /quotes/*", "date", { date: "2025-03-10" }),
      '"date": "invalid"',
    ],
    [
      accepting("POST /quotes", "validUntil", { validUntil: "2025-03-20" }),
      '"validUntil": "before_date"',
    ],
  ],
  "company.links": [
    [
      accepting("POST /tasks", "projectId", { projectId: null }),
      'POST /tasks: очікували 422 validation, fieldErrors: { "projectId": "invalid" }',
    ],
    [
      accepting("PATCH /tasks/*", "projectId", { projectId: undefined }),
      '"projectId": "invalid"',
    ],
    [anyClient("POST /deals"), '"clientId": "invalid"', "deals"],
    [anyClient("POST /quotes"), '"clientId": "invalid"', "quotes"],
    [anyClient("POST /orders"), '"clientId": "invalid"', "orders"],
    [anyClient(`POST /${INVOICES}`), '"clientId": "invalid"', INVOICES],
  ],
  "records.fixed": [
    [
      swap("PATCH /sales-payments/*", 403, () =>
        json({ id: "p1", version: 2 }),
      ),
      "запис виправляють дією, а не зміною",
    ],
    [changedAnyway(), "той самий запис, version"],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

export const DOCUMENT_FLAWS = { ...ACTION_FLAWS, ...LINK_FLAWS }
