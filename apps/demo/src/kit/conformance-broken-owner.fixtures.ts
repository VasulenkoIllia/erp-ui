import { COMPANY_HEADER } from "@/registry/lib/api"

import {
  accepting,
  answering,
  at,
  done,
  edit,
  forbidden,
  noNotes,
  note,
  profile,
  reauth,
  role,
  rows,
  swap,
  type Row,
} from "./conformance-broken-answers.fixtures"
import {
  refusal,
  type Breakage,
  type Flaw,
  type Flaws,
  type MockScenarioId,
  json,
  type Sent,
} from "./conformance-broken.fixtures"

/** Вади в останньому власнику, «Увійти як…», порядку пароля, токені API й адресі вебхука (ADR-0127). */

const lastOwner = () => refusal(409, "last_owner")

/** Лише `count`-та за сценарій відповідь із цим статусом на цій адресі стає іншою. */
function nth(
  address: string,
  status: number,
  count: number,
  answer: () => Response,
): Breakage {
  let seen = 0
  return swap(address, status, answer, () => {
    seen += 1
    return seen === count
  })
}
/** Друге `DELETE /me` (після пароля) сервер підтверджує, але нічого не робить. */
function fakeRemoval(): Breakage {
  let seen = 0
  return (sent, next) => {
    if (at("DELETE /me")(sent)) seen += 1
    return seen === 2 && at("DELETE /me")(sent)
      ? Promise.resolve(done())
      : next()
  }
}
const south = ({ headers }: Sent) => headers.get(COMPANY_HEADER) === "south"

const OWNER_FLAWS = {
  "owner.account": [
    // Права ролі забирають без пароля: далі сценарій лишив би власника без прав.
    [swap("PATCH /roles/*", 403, role(200)), "очікували 403 reauth_required"],
    [swap("DELETE /me", 409, reauth), "DELETE /me: очікували 409 last_owner"],
    // Рахує лише компанію запиту: у «Південь» власники ще є.
    [
      swap("DELETE /me", 409, reauth, south),
      "DELETE /me: очікували 409 last_owner",
    ],
    // Акаунт видаляють без пароля: сценарій зупиняється на новій людині й до власника не йде.
    [
      swap("DELETE /me", 403, done),
      "DELETE /me: очікували 403 reauth_required",
    ],
    // Відмовляє кожному власникові, хоч у компанії їх двоє.
    [
      swap("DELETE /me", 403, lastOwner),
      "DELETE /me: очікували 403 reauth_required",
    ],
    // Відповідає «видалено», а людина лишилась: прибирання забирає в неї повні права.
    [fakeRemoval(), "GET /me: очікували 401 unauthenticated"],
  ],
  "owner.role": [
    [
      nth("PATCH /roles/*", 409, 1, reauth),
      "PATCH /roles/owner: очікували 409 last_owner",
    ],
    // Заблокованого рахують за власника.
    [
      nth("PATCH /roles/*", 409, 2, reauth),
      "PATCH /roles/owner: очікували 409 last_owner",
    ],
    // Відмовляє й тоді, коли є другий власник: перша така відповідь — на чужій ролі, друга — на своїй.
    [
      nth("PATCH /roles/*", 403, 2, lastOwner),
      "PATCH /roles/owner: очікували 403 reauth_required",
    ],
    [swap("PATCH /roles/*", 403, role(200)), "очікували 403 reauth_required"],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

const START = "POST /auth/impersonation"
const STOP = "DELETE /auth/impersonation"
/** Відмову «Увійти як…» у цю людину сервер замінив запитом пароля. */
const startingAs = (userId: string, status: number, says: string): Flaw => [
  swap(START, status, reauth, ({ body }) => body.userId === userId),
  `POST /auth/impersonation: очікували ${says}`,
]
const withoutField = (event: Row, field: string): Row =>
  Object.fromEntries(Object.entries(event).filter(([key]) => key !== field))
const journal = (change: (events: Row[]) => Row[]): Breakage =>
  edit("GET /audit-events", (page) => ({
    ...page,
    data: change(rows(page.data)),
  }))

/** Кожну подію журнал приписує цій людині. */
const signedBy = (id: string) => (events: Row[]) =>
  events.map((event) => ({ ...event, actor: { type: "user", id, name: id } }))

const IMPERSONATION_FLAWS = {
  "impersonation.limits": [
    // «Глядач» права не має зовсім.
    [swap(START, 403, done), "очікували 403 forbidden"],
    startingAs("owner", 403, "403 forbidden"),
    // «Стеля» лише за компанією запиту.
    startingAs("viewer", 403, "403 forbidden"),
    startingAs("manager", 403, "403 forbidden"),
    // Без «стелі»: у людини є право, якого немає в адміністратора.
    startingAs("colleague", 403, "403 forbidden"),
    startingAs("stranger", 404, "404 not_found"),
    startingAs("owner", 422, '422 validation, fieldErrors: { "userId"'),
    startingAs("colleague", 422, '422 validation, fieldErrors: { "reason"'),
  ],
  "impersonation.session": [
    [
      edit("GET /me", (me) => withoutField(me, "impersonator")),
      "профіль людини з `impersonator`",
    ],
    // Права адміністратора, а не людини.
    [swap("POST /notes", 403, note), "POST /notes: очікували 403 forbidden"],
    [swap(START, 409, done), "очікували 409 conflict"],
    [
      (sent, next) => (at(STOP)(sent) ? Promise.resolve(done()) : next()),
      "профіль самого адміністратора",
    ],
    [swap(STOP, 409, done), "очікували 409 conflict"],
    // Підтвердження паролем пережило «Увійти як…».
    [nth(START, 403, 2, done), "очікували 403 reauth_required"],
  ],
  "impersonation.company": [
    [
      edit("GET /me", (me) => ({
        ...me,
        companies: [...rows(me.companies), { id: "south", name: "Південь" }],
      })),
      "лише компанію, де почали",
    ],
    [swap("GET /me", 403, profile), "GET /me: очікували 403 forbidden"],
    [swap("GET /notes", 403, noNotes), "GET /notes: очікували 403 forbidden"],
  ],
  "impersonation.denied": [
    [
      swap("POST /me/api-tokens", 403, () => refusal(422, "validation")),
      "POST /me/api-tokens → 422",
    ],
    [swap("DELETE /me/sessions", 403, done), "DELETE /me/sessions → 204"],
    [swap("PATCH /company", 403, forbidden), "PATCH /company → 403"],
    [swap("DELETE /me", 403, reauth), "DELETE /me → 403"],
    [swap("POST /me/push/subscriptions", 403, done), "/subscriptions → 204"],
  ],
  "impersonation.journal": [
    [
      journal((events) => events.map((event) => withoutField(event, "reason"))),
      "подію початку з причиною",
    ],
    [journal(signedBy("colleague")), "подію початку з причиною"],
    [
      journal((events) =>
        events.map((event) =>
          event.action === "auth.impersonation_ended"
            ? withoutField(event, "target")
            : event,
        ),
      ),
      "подію завершення",
    ],
    [
      journal((events) =>
        events.filter(({ action }) => action !== "auth.impersonation_ended"),
      ),
      "подію завершення",
    ],
    [
      journal((events) =>
        events.map((event) => withoutField(event, "impersonatedBy")),
      ),
      "`impersonatedBy: Перевірка Власник`",
    ],
  ],
  "impersonation.admin-lost": [
    // Адміністратора виведено на всіх пристроях, а потім заблоковано.
    [nth("GET /me", 401, 1, profile), "GET /me: очікували 401 unauthenticated"],
    [nth("GET /me", 401, 2, profile), "GET /me: очікували 401 unauthenticated"],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

const ORDER_FLAWS = {
  "admin.policy-read": [
    // Лише `security:read`: хто може змінити політику, її не бачить.
    [
      swap("GET /security-policy", 200, forbidden),
      "GET /security-policy: очікували 200",
    ],
    [
      answering("GET /security-policy", "GET /security-policy"),
      "GET /security-policy: очікували 403 forbidden",
    ],
  ],
  // Пароль — раніше за поля форми.
  "admin.reauth-last": [
    [swap("POST /users/*/block", 422, reauth), '"reason": "required"'],
    [swap("POST /users/*/reset-factors", 422, reauth), '"reason": "required"'],
    [swap(START, 422, reauth), '"reason": "required"'],
    [swap("POST /invitations", 422, reauth), '"email": "required"'],
    [swap("POST /me/api-tokens", 422, reauth), '"name": "required"'],
    [swap("POST /webhooks", 422, reauth), '"url": "required"'],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

const createdAt = "2026-12-24T10:00:00.000Z"
const webhook = {
  id: "w1",
  url: "https://hooks.erp-ui.example/",
  events: [],
  active: true,
  secretPrefix: "whsec_1",
  createdAt,
  lastDelivery: null,
  failures: 0,
}
const createdWebhook = () => json({ webhook, secret: "whsec_1" }, 201)
const createdToken = () =>
  json(
    {
      token: "erp_1",
      item: {
        id: "t1",
        name: "Токен",
        prefix: "erp_",
        scopes: [],
        createdAt,
        expiresAt: null,
      },
    },
    201,
  )
const byToken = ({ headers }: Sent) => headers.has("Authorization")
const outsideUrl = { url: webhook.url }

const TOKEN_FLAWS = {
  "tokens.reauth": [
    [
      swap("POST /me/api-tokens", 403, createdToken),
      "POST /me/api-tokens: очікували 403 reauth_required",
    ],
    [
      edit("GET /me/api-tokens", (list) => ({ ...list, scopes: [] })),
      "права, які «Власник» дає токену",
    ],
  ],
  "webhooks.reauth": [
    // Перший запит пароля — ще до підписки сценарію.
    [
      nth("POST /webhooks", 403, 2, createdWebhook),
      "POST /webhooks: очікували 403 reauth_required",
    ],
    [
      swap("PATCH /webhooks/*", 403, () => json(webhook)),
      "очікували 403 reauth_required, сервер відповів 200",
    ],
    [
      swap("POST /webhooks/*/rotate-secret", 403, () =>
        json({ secret: "whsec_1" }),
      ),
      "/rotate-secret: очікували 403 reauth_required",
    ],
  ],
  "webhooks.address-change": [
    [accepting("PATCH /webhooks/*", "url", outsideUrl), '"url": "internal"'],
  ],
  "tokens.request": [
    [swap("GET /notes/*", 404, note), "очікували 404 not_found"],
    // Компанія із заголовка, а не токена.
    [swap("GET /notes/*", 403, note), "очікували 403 forbidden"],
    // Права власника, а не токена.
    [swap("POST /notes", 403, note), "POST /notes: очікували 403 forbidden"],
    [
      swap("PATCH /notes/*", 403, note),
      "очікували 403 forbidden, сервер відповів 200",
    ],
    [
      swap("DELETE /notes/*", 403, done),
      "очікували 403 forbidden, сервер відповів 204",
    ],
    [
      swap("POST /notes/bulk/delete", 403, () => json({ jobId: "j1" }, 202)),
      "/bulk/delete: очікували 403 forbidden",
    ],
    // Кожен запис без `Origin` відхилено: інтеграція не запише нічого.
    [
      swap("POST /notes", 201, forbidden, byToken),
      "POST /notes: очікували 201",
    ],
    [swap("GET /me", 403, profile, byToken), "GET /me → 200"],
    ...["GET /sessions", "GET /users"].map((address): Flaw => [
      swap(address, 403, noNotes, byToken),
      `${address} → 200`,
    ]),
    [swap("POST /roles", 403, role(201), byToken), "POST /roles → 201"],
    [swap("GET /notes/*", 401, note), "очікували 401 unauthenticated"],
  ],
  "tokens.cookie": [
    // Токен не діє, тож сервер повернувся до сесії.
    [swap("GET /notes/*", 401, note, byToken), "очікували 401 unauthenticated"],
  ],
  "tokens.owner": [
    [swap("GET /notes/*", 403, note), "очікували 403 forbidden"],
    [swap("GET /notes/*", 401, note), "очікували 401 unauthenticated"],
  ],
  "webhooks.address": [
    [
      accepting("POST /webhooks", "url", outsideUrl, ({ body }) =>
        String(body.url).startsWith("http:"),
      ),
      '"url": "insecure"',
    ],
    [
      edit("GET /webhooks", (list) => ({ ...list, events: [] })),
      "події, на які можна підписатись",
    ],
    ...["169.254", "10.0", "[fd00", "127.0", "localhost"].map((host): Flaw => [
      accepting("POST /webhooks", "url", outsideUrl, ({ body }) =>
        String(body.url).includes(host),
      ),
      '"url": "internal"',
    ]),
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

export const OWNER_AND_OUTSIDE_FLAWS = {
  ...OWNER_FLAWS,
  ...IMPERSONATION_FLAWS,
  ...ORDER_FLAWS,
  ...TOKEN_FLAWS,
} as const
