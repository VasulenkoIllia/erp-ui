import { CONFORMANCE_PEOPLE } from "@/registry/tools/conformance/conformance-seed"

import {
  at,
  swap,
  edit,
  inCompany,
  rows,
  texts,
  done,
  invitation,
  profile,
  forbidden,
  reauth,
  signedIn,
  person,
  noNotes,
  north,
  type Row,
} from "./conformance-broken-answers.fixtures"
import {
  json,
  refusal,
  withBody,
  type Flaw,
  type Flaws,
  type MockScenarioId,
  type Sent,
} from "./conformance-broken.fixtures"
import { mockConformanceOptions } from "./conformance.fixtures"

/** Вади в людях, їхньому доступі й запрошеннях. */

/** Токен справді той, що в листі: сервер із вадою віддав би його разом із запрошенням. */
const withToken = async (row: Row) => ({
  ...row,
  link: `/login/invite?token=${String(
    await mockConformanceOptions
      .inviteToken?.(String(row.email))
      .catch(() => ""),
  )}`,
})
/** Лише `count`-те запрошення сценарію: кожне перевіряє свою втрату прав. */
const nthInvitation = (count: number) => {
  const seen = new Set<unknown>()
  return ({ body }: Sent) => {
    seen.add(body.token)
    return seen.size === count
  }
}
const inviteScreen = () =>
  json({ email: "new@erp-ui.example", companyName: "Північ" })

const PEOPLE_FLAWS = {
  "people.company": [
    [inCompany("GET /users", "north", "south"), "порожній список: людина"],
    [swap("GET /users/*", 404, person), "очікували 404 not_found"],
    [inCompany("GET /users/*", "south", "north"), "лише роль owner"],
    // Ролі обох компаній разом.
    [
      edit(
        "GET /users/*",
        (body) => ({
          ...body,
          roles: [...rows(body.roles), { id: "viewer", name: "Глядач" }],
        }),
        (sent) => !north(sent),
      ),
      "лише роль owner",
    ],
    [inCompany("GET /users/*", "north", "south"), "очікували 404 not_found"],
  ],
  "people.directory": [
    [
      edit("GET /users", ({ data, ...body }) => ({
        ...body,
        data: rows(data).map((row) => ({ ...row, status: "active" })),
      })),
      "без status",
    ],
    [
      edit("GET /users/*", (body) => ({ ...body, twoFactor: true })),
      "без twoFactor",
    ],
    [
      swap("GET /users", 403, () => json({ data: [], total: 1 })),
      "GET /users?status=blocked: очікували 403 forbidden",
    ],
    ...["roles", "twoFactor"].map((field): Flaw => [
      swap(
        "GET /users",
        403,
        () => json({ data: [], total: 1 }),
        ({ search }) => search.has(field),
      ),
      `GET /users?${field}=`,
    ]),
  ],
  "people.version": [
    [
      edit("GET /users/*", (body) => ({ ...body, version: 1 })),
      "`version` більшу за 1",
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

const ACCESS_FLAWS = {
  "access.company": [
    [
      swap("GET /users/*/access", 404, forbidden),
      "GET /users/stranger/access: очікували 404 not_found",
    ],
    [
      swap("POST /users/*/block", 404, done),
      "POST /users/stranger/block: очікували 404 not_found",
    ],
    [
      swap("POST /users/*/unblock", 404, done),
      "POST /users/stranger/unblock: очікували 404 not_found",
    ],
  ],
  "access.self": [
    [
      swap("POST /users/*/block", 422, done),
      'POST /users/manager/block: очікували 422 validation, fieldErrors: { "userId": "invalid" }',
    ],
    [
      swap("POST /users/*/remove-from-company", 422, done),
      'remove-from-company: очікували 422 validation, fieldErrors: { "userId": "invalid" }',
    ],
  ],
  "access.ceiling": [
    [
      edit("GET /users/*/access", (body) => ({ ...body, canManage: true })),
      "`canManage` не `true`",
    ],
    [
      edit("GET /users/*/access", (body) => ({ ...body, canRemove: true })),
      "`canRemove` не `true`",
    ],
    // «Стеля» лише за компанією запиту: облікового запису з другої компанії не бережуть.
    [
      swap("POST /users/*/block", 403, done, ({ path }) =>
        path.includes("viewer"),
      ),
      "POST /users/viewer/block: очікували 403 forbidden",
    ],
    [
      swap("POST /users/*/unblock", 403, done),
      "/unblock: очікували 403 forbidden",
    ],
    [
      swap("POST /users/*/remove-from-company", 403, reauth),
      "POST /users/owner/remove-from-company: очікували 403 forbidden",
    ],
  ],
  "access.block": [
    [swap("POST /users/*/block", 422, done), '"reason": "required"'],
    [
      edit("GET /users/*/access", (body) => ({ ...body, status: "active" })),
      "стан blocked із причиною",
    ],
    // Сесія живе до кінця терміну, хоч людину вже заблоковано.
    [swap("GET /me", 401, profile), "GET /me: очікували 401 unauthenticated"],
    // Профіль сервер звіряє з базою, а решту адрес — із токеном.
    [swap("GET /notes", 401, noNotes), "GET /notes: очікували 401"],
    [
      swap("POST /auth/login", 403, () => refusal(401, "unauthenticated")),
      "очікували 403 account_blocked",
    ],
  ],
  "access.sign-out": [
    [swap("GET /me", 401, profile), "GET /me: очікували 401 unauthenticated"],
    [swap("GET /notes", 401, noNotes), "GET /notes: очікували 401"],
  ],
  "access.sessions": [
    [
      inCompany("GET /sessions", "north", "south"),
      "список без сесій людини іншої компанії",
    ],
    [swap("GET /sessions", 200, noNotes), "сесію людини, що щойно ввійшла"],
    [
      swap("DELETE /sessions/*", 404, done),
      "DELETE /sessions/session-stranger: очікували 404 not_found",
    ],
    [
      swap("DELETE /sessions/*", 403, done),
      "DELETE /sessions/session-owner: очікували 403 forbidden",
    ],
  ],
  "access.remove": [
    [
      swap("GET /users/*/access", 404, forbidden),
      "/access: очікували 404 not_found",
    ],
    [
      edit("GET /me", (me) => ({
        ...me,
        companies: rows(me.companies).length
          ? me.companies
          : [{ id: "north", name: "Північ" }],
      })),
      "профіль без жодної компанії",
    ],
    [swap("GET /me", 403, profile, north), "GET /me: очікували 403 forbidden"],
    [swap("GET /notes", 403, noNotes), "GET /notes: очікували 403 forbidden"],
    [
      swap("POST /users/*/remove-from-company", 403, done),
      "очікували 403 reauth_required",
    ],
    [
      withBody(
        ({ method, path, search }) =>
          method === "GET" && path === "/users" && search.has("q"),
        (body) => ({ ...body, total: 1 }),
      ),
      "порожній список людей",
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

const INVITATION_FLAWS = {
  "invitations.validate": [
    [
      swap(
        "POST /invitations",
        422,
        invitation(201),
        ({ body }) => body.email === CONFORMANCE_PEOPLE.colleague.email,
      ),
      '"email": "taken"',
    ],
    [
      swap("POST /invitations", 422, invitation(201), ({ body }) =>
        texts(body.roles).includes("conformance-unknown"),
      ),
      '"roles": "invalid"',
    ],
  ],
  "invitations.ceiling": [
    [
      swap("POST /invitations", 403, invitation(201)),
      "POST /invitations: очікували 403 forbidden",
    ],
    [
      swap("POST /invitations/*/resend", 403, () =>
        refusal(429, "rate_limited"),
      ),
      "/resend: очікували 403 forbidden",
    ],
    [swap("DELETE /invitations/*", 403, done), "очікували 403 forbidden"],
  ],
  "invitations.company": [
    // Відповідь каже, що адреса вже працює в іншій компанії.
    [
      swap("POST /invitations", 201, () => refusal(409, "conflict")),
      "очікували 200 чи 201",
    ],
    [
      inCompany("GET /invitations", "south", "north"),
      "без запрошення «Перевірка Північ»",
    ],
    [swap("DELETE /invitations/*", 404, forbidden), "очікували 404 not_found"],
  ],
  "invitations.resend": [
    [
      swap("POST /invitations/*/resend", 429, invitation(200)),
      "очікували 429 rate_limited",
    ],
  ],
  "invitations.accept": [
    [
      async (sent, next) => {
        const response = await next()
        if (!response.ok || !at("POST /invitations")(sent)) return response
        return json(await withToken((await response.json()) as Row), 201)
      },
      "POST /invitations: у відповіді токен запрошення",
    ],
    [
      async (sent, next) => {
        const response = await next()
        if (!response.ok || !at("GET /invitations")(sent)) return response
        const list = (await response.json()) as Row[]
        return json(await Promise.all(list.map(withToken)))
      },
      "GET /invitations: у відповіді токен запрошення",
    ],
    // Кожному прийнятому — роль з усіма правами.
    [
      edit("GET /me", (me) => ({ ...me, permissions: ["*"] }), north),
      "лише права ролі запрошення",
    ],
    [
      edit(
        "GET /me",
        (me) => ({
          ...me,
          companies: [...rows(me.companies), { id: "south", name: "Південь" }],
        }),
        north,
      ),
      "одну компанію — ту, що запросила",
    ],
    [swap("POST /auth/invite/accept", 422, signedIn), '"name": "required"'],
    [
      swap("POST /auth/invite/check", 410, inviteScreen),
      "POST /auth/invite/check: очікували 410 token_expired",
    ],
    [
      swap("POST /auth/invite/accept", 410, signedIn),
      "POST /auth/invite/accept: очікували 410 token_expired",
    ],
  ],
  "invitations.account": [
    [swap("POST /auth/invite/accept", 409, signedIn), "очікували 409 conflict"],
    // Без пароля приймає будь-хто, хто має посилання.
    [
      swap(
        "POST /auth/invite/accept",
        409,
        signedIn,
        ({ body }) => !("password" in body),
      ),
      "очікували 409 conflict",
    ],
  ],
  // По черзі: людину понижено, заблоковано, роль стала сильнішою за неї.
  "invitations.inviter": [
    [
      swap("POST /auth/invite/check", 410, inviteScreen, nthInvitation(1)),
      "POST /auth/invite/check: очікували 410 token_expired",
    ],
    [
      swap("POST /auth/invite/check", 410, inviteScreen, nthInvitation(2)),
      "POST /auth/invite/check: очікували 410 token_expired",
    ],
    [
      swap("POST /auth/invite/check", 410, inviteScreen, nthInvitation(3)),
      "POST /auth/invite/check: очікували 410 token_expired",
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

export const PEOPLE_AND_ACCESS_FLAWS = {
  ...PEOPLE_FLAWS,
  ...ACCESS_FLAWS,
  ...INVITATION_FLAWS,
} as const
