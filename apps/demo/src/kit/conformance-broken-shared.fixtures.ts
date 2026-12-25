import {
  accepting,
  allSucceeded,
  at,
  edit,
  failedAs,
  implying,
  inCompany,
  north,
  note,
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

/** Вади в масових діях, закріпленні, журналі, вебхуках і токенах API. */

const BULK_FLAWS = {
  "bulk.delete": [
    [edit("GET /jobs/*", allSucceeded), "вдалося 2, не вдалося 1"],
    [
      edit("GET /jobs/*", failedAs("not_found", "forbidden")),
      'невдачу "not_found"',
    ],
    [
      edit("GET /jobs/*", failedAs("submitted", "forbidden")),
      'невдачу "submitted"',
      "quotes",
    ],
    [swap("GET /notes/*", 404, note), "очікували 404 not_found"],
    // Задача каже «проведений не видаляють», а документа вже немає.
    [
      swap("GET /quotes/*", 200, () => refusal(404, "not_found")),
      "очікували 200",
      "quotes",
    ],
  ],
  "bulk.filter": [
    // Знятий із вибору запис видалено разом із рештою.
    [
      (sent, next) =>
        at("POST /notes/bulk/delete")(sent)
          ? next({ body: { ...sent.body, exclude: [] } })
          : next(),
      "вдалося 30, не вдалося 0",
    ],
    // Лише перша сторінка фільтра.
    [
      edit("GET /jobs/*", (job) => ({
        ...job,
        total: 25,
        processed: 25,
        succeeded: 25,
      })),
      "вдалося 30, не вдалося 0",
    ],
  ],
  "bulk.transition": [
    [
      accepting("POST /quotes/bulk/cancel", "reason", { reason: "Помилка" }),
      '"reason": "required"',
    ],
    [
      edit("GET /jobs/*", failedAs("transition_not_allowed", "forbidden")),
      'невдачу "transition_not_allowed"',
    ],
    [
      edit("GET /jobs/*", failedAs("not_found", "forbidden")),
      'невдачу "not_found"',
    ],
    [
      edit("GET /quotes/*", (quote) => ({ ...quote, docStatus: "draft" })),
      'docStatus "cancelled" після масової дії',
    ],
  ],
  "bulk.rights": [
    [
      swap("POST /notes/bulk/delete", 403, () => json({ jobId: "j1" }, 202)),
      "очікували 403 forbidden",
    ],
    [
      swap("POST /notes/bulk/delete", 422, () => json({ jobId: "j1" }, 202)),
      "очікували 422 validation",
    ],
    // Право звірено лише на видаленні.
    [
      swap("POST /quotes/bulk/cancel", 403, () => json({ jobId: "j1" }, 202)),
      "/bulk/cancel: очікували 403 forbidden",
      "quotes",
    ],
    [repeating("GET /jobs/*", 404), "очікували 404 not_found"],
  ],
  "bulk.action-right": [
    [
      implying("notes:update", "notes:delete"),
      "/bulk/delete: очікували 403 forbidden",
      "notes",
    ],
    // Задачу бачить кожен, хто має право на цю масову дію.
    [repeating("GET /jobs/*", 404), "очікували 404 not_found", "notes"],
  ],
  // `delete:own` прочитано як `delete`.
  "bulk.own": [
    [edit("GET /jobs/*", allSucceeded), "вдалося 1, не вдалося 1"],
    [
      swap("GET /notes/*", 200, () => refusal(404, "not_found")),
      "очікували 200",
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

/** Закріплення одне на всіх: перший список після `PUT` бачить і той, хто нічого не закріплював. */
function pinnedForAll(): Breakage {
  let seen: string | undefined
  let isPinned = false
  return async (sent, next) => {
    if (at("PUT /notes/*/pin")(sent)) {
      isPinned = true
      seen = undefined
    }
    if (!isPinned || !at("GET /notes")(sent)) return next()
    seen ??= await (await next()).text()
    return new Response(seen)
  }
}

const PIN_FLAWS = {
  "pins.order": [
    [
      withBody(at("GET /notes"), ({ data, ...page }) => ({
        ...page,
        data: rows(data).toSorted((left, right) =>
          String(left.title) < String(right.title) ? -1 : 1,
        ),
      })),
      "першим із `pinned: true`",
    ],
    [pinnedForAll(), "на своєму місці без `pinned`"],
    // Повтор після загубленої відповіді — помилка.
    [
      ((): Breakage => {
        let isPinned = false
        return (sent, next) => {
          if (!at("PUT /notes/*/pin")(sent)) return next()
          if (isPinned) return Promise.resolve(refusal(409, "conflict"))
          isPinned = true
          return next()
        }
      })(),
      "очікували 204",
    ],
  ],
  "pins.company": [
    [
      inCompany("PUT /notes/*/pin", "south", "north"),
      "/pin: очікували 404 not_found, сервер відповів 204",
    ],
    [
      inCompany("DELETE /notes/*/pin", "south", "north"),
      "/pin: очікували 404 not_found, сервер відповів 204",
    ],
    // Відповів 404, а чуже закріплення зняв.
    [
      edit("GET /notes/*", (record) => ({ ...record, pinned: false })),
      "запис і далі закріплений",
    ],
    [
      swap("PUT /notes/*/pin", 403, () => refusal(404, "not_found")),
      "очікували 403 forbidden",
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

/** Подію іншої компанії надіслано підпискам усіх: доставка про свій запис, а в ній і чужий. */
function sharedEvents(): Breakage {
  let foreign: unknown
  const isNew = at("POST /notes")
  const withForeign = edit("GET /webhooks/*/deliveries", (page) => ({
    ...page,
    data: rows(page.data).flatMap((delivery) => [
      delivery,
      {
        ...delivery,
        id: "d-foreign",
        request: {
          headers: {},
          body: JSON.stringify({ id: "d-foreign", data: { id: foreign } }),
        },
      },
    ]),
  }))
  return async (sent, next) => {
    const response = await withForeign(sent, next)
    // Сценарій створює чужий запис першим.
    if (isNew(sent) && response.ok)
      foreign ??= ((await response.clone().json()) as Row).id
    return response
  }
}

/** Те, що показують раз після створення, лишилось у списку. */
function leaking(
  address: string,
  show: (created: Row, list: Row) => Row,
): Breakage {
  let created: Row | undefined
  const isHere = at(address)
  return async (sent, next) => {
    const response = await next()
    if (sent.path !== address.split(" ")[1] || !response.ok) return response
    const body = (await response.clone().json()) as Row
    if (sent.method === "POST") created = body
    return isHere(sent) && created ? json(show(created, body)) : response
  }
}

const TOKENS = "GET /me/api-tokens"
const withToken = (change: (created: Row) => Row) =>
  leaking(TOKENS, (created, list) => ({
    ...list,
    tokens: [...rows(list.tokens), change(created)],
  }))

const everyonesTokens = withToken(({ item }) => item as Row)

/** Компанію журналу додано лише до фільтра за записом, а не до всієї стрічки. */
const sharedFeed: Breakage = (sent, next) =>
  sent.search.has("targetId")
    ? next()
    : inCompany("GET /audit-events", "south", "north")(sent, next)

const JOURNAL_FLAWS = {
  "webhooks.company": [
    [inCompany("GET /webhooks", "south", "north"), "в іншій компанії"],
    [
      inCompany("POST /webhooks/*/test", "south", "north"),
      "очікували 404 not_found",
    ],
    [
      inCompany("GET /webhooks/*/deliveries", "south", "north"),
      "очікували 404 not_found",
    ],
    [
      inCompany("POST /webhook-deliveries/*/redeliver", "south", "north"),
      "/redeliver: очікували 404 not_found",
    ],
    [
      leaking("GET /webhooks", ({ secret }, list) => ({
        ...list,
        webhooks: rows(list.webhooks).map((item) => ({ ...item, secret })),
      })),
      "GET /webhooks: очікували відповідь без секрету",
    ],
  ],
  "webhooks.events": [[sharedEvents(), "жодної доставки про запис"]],
  "tokens.company": [
    [inCompany(TOKENS, "south", "north"), "в іншій компанії"],
    [
      swap("POST /me/api-tokens", 403, () => refusal(422, "validation")),
      "очікували 403 forbidden",
    ],
    [
      withToken(({ token, item }) => ({ ...(item as Row), token })),
      "GET /me/api-tokens: очікували відповідь без секрету",
    ],
    // Перелік компанії, а не людини.
    [
      (sent, next) => (north(sent) ? everyonesTokens(sent, next) : next()),
      "в іншої людини",
    ],
    [
      inCompany("DELETE /me/api-tokens/*", "south", "north"),
      "очікували 404 not_found",
    ],
  ],
  "tokens.scopes": [
    // Права типової компанії: у ній «Глядач» може все.
    [inCompany(TOKENS, "north", "south"), "у переліку «Глядача» права"],
    // Токени — лише для власника: перелік інших порожній.
    [
      edit(TOKENS, (list) =>
        rows(list.scopes).some(({ id }) => id === "notes:delete")
          ? list
          : { ...list, scopes: [] },
      ),
      "у переліку «Глядача» права",
    ],
    [
      edit(TOKENS, (list) => ({
        ...list,
        scopes: [
          ...rows(list.scopes),
          { id: "users:read", label: "Люди: перегляд", group: "Люди" },
        ],
      })),
      "у переліку прав токена «users:read»",
    ],
    [
      accepting("POST /me/api-tokens", "scopes", { scopes: ["notes:read"] }),
      '"scopes": "invalid"',
    ],
  ],
  "audit.company": [
    [
      inCompany("GET /audit-events", "south", "north"),
      "очікували порожній журнал",
    ],
    [
      edit("GET /audit-events", (page) => ({ ...page, data: [], total: 0 })),
      "події лише про запис",
    ],
    [sharedFeed, "стрічку без події про"],
    [
      swap("GET /audit-events", 403, () => json({ data: [], total: 0 })),
      "очікували 403 forbidden",
    ],
  ],
  "audit.export": [
    [
      inCompany("GET /audit-events/export", "south", "north"),
      "у вивантаженні іншої компанії",
    ],
    [
      swap("GET /audit-events/export", 200, () => new Response("Час;Дія")),
      "очікували подію про запис",
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

export const SHARED_FLAWS = { ...BULK_FLAWS, ...PIN_FLAWS, ...JOURNAL_FLAWS }
