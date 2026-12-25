import { CONFORMANCE_ROLE_NAMES } from "@/registry/tools/conformance/conformance-seed"

import {
  swap,
  edit,
  inCompany,
  rows,
  texts,
  done,
  role,
  invitation,
  forbidden,
  reauth,
  note,
  north,
  type Row,
} from "./conformance-broken-answers.fixtures"
import {
  isList,
  isRecord,
  json,
  refusal,
  withBody,
  type Flaws,
  type MockScenarioId,
} from "./conformance-broken.fixtures"

/** Вади в налаштуваннях компанії, адресах керування, ролях і правах на запис. */

const COMPANY_FLAWS = {
  "company.profile": [
    [
      inCompany("GET /company", "south", "north"),
      "реквізити другої компанії без змін",
    ],
    [
      swap("PATCH /company", 422, () =>
        json({
          id: "north",
          name: "Північ",
          legalName: "",
          kind: "legal",
          vatPayer: false,
          logoUrl: null,
          stampUrl: null,
          branches: [],
        }),
      ),
      '"legalName": "required"',
    ],
  ],
  "company.branches": [
    [
      swap("PATCH /company/branches/*", 404, () =>
        json({ id: "b1", name: "Філія" }),
      ),
      "очікували 404 not_found",
    ],
    [swap("DELETE /company/branches/*", 404, done), "очікували 404 not_found"],
    [
      swap("POST /company/branches", 422, () =>
        json({ id: "b1", name: "" }, 201),
      ),
      '"name": "required"',
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

const ADMIN_FLAWS = {
  "admin.rights": [
    [
      swap("GET /audit-events", 403, () => json({ data: [], total: 0 })),
      "GET /audit-events → 200",
    ],
    // Спершу шукає роль, потім перевіряє право.
    [swap("DELETE /roles/*", 403, () => refusal(404, "not_found")), "→ 404"],
    // Права беруться з типової компанії, де людина може все.
    [inCompany("GET /sessions", "north", "south"), "GET /sessions → 200"],
  ],
  // Членства не перевірено: чужий заголовок сервер пропускає повз.
  "admin.membership": [
    [inCompany("GET /roles", "north", "south"), "GET /roles → 200"],
    [inCompany("GET /company", "north", "south"), "GET /company → 200"],
    [inCompany("GET /users", "north", "south"), "GET /users → 200"],
    [inCompany("POST /invitations", "north", "south"), "POST /invitations → "],
  ],
  "admin.policy": [
    [
      edit("GET /security-policy", (body) => ({ ...body, canUpdate: true })),
      "`canUpdate` не `true`",
    ],
    [
      swap("PUT /security-policy", 403, reauth),
      "PUT /security-policy: очікували 403 forbidden",
    ],
  ],
  "admin.reauth": [
    [
      swap("POST /invitations", 403, invitation(201)),
      "POST /invitations: очікували 403 reauth_required",
    ],
    [
      swap("POST /users/*/block", 403, done),
      "/block: очікували 403 reauth_required",
    ],
    [
      swap("POST /users/*/unblock", 403, done),
      "/unblock: очікували 403 reauth_required",
    ],
    [
      swap("POST /users/*/reset-factors", 403, done),
      "/reset-factors: очікували 403 reauth_required",
    ],
    [
      swap("POST /auth/impersonation", 403, done),
      "/auth/impersonation: очікували 403 reauth_required",
    ],
    [
      swap("POST /me/email", 403, () =>
        json({ methods: ["email"], method: "email", secondFactor: false }),
      ),
      "POST /me/email: очікували 403 reauth_required",
    ],
    // Приймає будь-який пароль.
    [
      swap("POST /auth/reauth", 422, () =>
        json({ grantedUntil: "2026-12-24T10:00:00.000Z" }),
      ),
      '"password": "invalid"',
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

const ROLE_FLAWS = {
  "roles.validate": [
    [
      swap(
        "POST /roles",
        422,
        role(201),
        ({ body }) => body.name === CONFORMANCE_ROLE_NAMES.viewer,
      ),
      '"name": "taken"',
    ],
    [
      swap("POST /roles", 422, role(201), ({ body }) =>
        texts(body.permissions).some((item) => item.endsWith(":own")),
      ),
      '"permissions": "invalid"',
    ],
    [
      swap("PATCH /roles/*", 422, role(200), ({ body }) => "name" in body),
      '"name": "taken"',
    ],
  ],
  "roles.ceiling": [
    [
      swap("POST /roles", 403, role(201)),
      "POST /roles: очікували 403 forbidden",
    ],
    // Знає лише про `*`: право на один ресурс видає.
    [
      swap("POST /roles", 403, role(201), ({ body }) =>
        texts(body.permissions).includes("notes:update"),
      ),
      "POST /roles: очікували 403 forbidden",
    ],
    [
      swap("PATCH /roles/*", 403, role(200), ({ body }) => "name" in body),
      "очікували 403 forbidden",
    ],
    [swap("DELETE /roles/*", 403, done), "очікували 403 forbidden"],
    // Просить пароль, щоб потім відмовити.
    [
      swap(
        "PUT /users/*/roles",
        403,
        reauth,
        ({ body }) => texts(body.roles).length > 0,
      ),
      "очікували 403 forbidden",
    ],
    [
      edit("GET /roles", (body) => ({
        ...body,
        roles: rows(body.roles).map((item) =>
          String(item.name).startsWith("Перевірка:")
            ? item
            : { ...item, name: "Переглядач" },
        ),
      })),
      "без змін після відмови",
    ],
  ],
  "roles.ceiling-own": [
    [
      swap("POST /roles", 403, role(201)),
      "POST /roles: очікували 403 forbidden",
    ],
    [
      swap("POST /roles", 201, forbidden, ({ body }) =>
        texts(body.permissions).some((item) => item.endsWith(":own")),
      ),
      "очікували 200 чи 201",
    ],
    [swap("PATCH /roles/*", 403, role(200)), "PATCH /roles/"],
  ],
  "roles.company": [
    [
      swap("POST /invitations", 422, invitation(201)),
      "POST /invitations: очікували 422",
    ],
    [
      inCompany("GET /roles", "north", "south"),
      "список без ролі іншої компанії",
    ],
    [swap("PATCH /roles/*", 404, role(200)), "очікували 404 not_found"],
    [swap("PUT /users/*/roles", 422, done), '"roles": "invalid"'],
    [
      swap("PUT /users/*/roles", 404, forbidden),
      "PUT /users/stranger/roles: очікували 404 not_found",
    ],
  ],
  "roles.assigned": [
    [
      edit("GET /roles", (body) => ({
        ...body,
        roles: rows(body.roles).map((item) => ({ ...item, usersCount: 0 })),
      })),
      "`usersCount: 1`",
    ],
    [swap("DELETE /roles/*", 409, done), "очікували 409 conflict"],
  ],
  "roles.effect": [
    [
      edit("GET /me", (me) => ({ ...me, permissions: [] }), north),
      "права нової ролі",
    ],
    // Права з токена, виданого під час входу.
    [
      edit(
        "GET /me",
        (me) => ({
          ...me,
          permissions: texts(me.permissions).length
            ? me.permissions
            : ["notes:read"],
        }),
        north,
      ),
      "жодного права після того",
    ],
    [
      swap("GET /notes", 403, () => json({ data: [], total: 0 })),
      "GET /notes: очікували 403 forbidden",
    ],
  ],
  "roles.self": [
    [
      swap(
        "PUT /users/*/roles",
        422,
        done,
        ({ body }) => texts(body.roles).length > 0,
      ),
      '"userId": "invalid"',
    ],
    [
      swap(
        "PUT /users/*/roles",
        422,
        done,
        ({ body }) => texts(body.roles).length === 0,
      ),
      '"roles": "required"',
    ],
  ],
  "roles.reauth": [
    [
      swap("PUT /users/*/roles", 403, done),
      "PUT /users/colleague/roles: очікували 403 reauth_required",
    ],
    [swap("PATCH /roles/*", 403, role(200)), "очікували 403 reauth_required"],
    [
      swap("PATCH /roles/*", 200, reauth, ({ body }) => "name" in body),
      "очікували 200 чи 201",
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

const marked = (deniedActions: Record<string, string>) => (record: Row) => ({
  ...record,
  deniedActions,
})
const unmarked = (record: Row) => ({ ...record, deniedActions: undefined })
const inList =
  (change: (record: Row) => Row) =>
  ({ data, ...body }: Row): Row => ({ ...body, data: rows(data).map(change) })

const RIGHT_FLAWS = {
  "records.permanent": [
    // Ресурс без цього правила: запис справді видаляється.
    [(_sent, next) => next(), "на запис посилаються інші документи", "notes"],
    // Каже «немає такої адреси», а запис зник.
    [
      swap("DELETE /notes/*", 204, () => refusal(404, "not_found")),
      "очікували 200",
      "notes",
    ],
  ],
  "rights.own-read": [
    [
      withBody(
        (sent) => isList(sent) && sent.search.has("q"),
        (body) => ({ ...body, total: 2 }),
      ),
      "лише свій запис",
    ],
    [
      withBody(
        (sent) => isList(sent) && sent.search.has("id"),
        (body) => ({ ...body, total: 1 }),
      ),
      "порожню добірку за `id` чужого запису",
    ],
    [swap("GET /notes/*", 404, forbidden), "очікували 404 not_found"],
    [
      swap(
        "PATCH /notes/*",
        404,
        () => refusal(409, "conflict"),
        ({ body }) => Number(body.version) < 0,
      ),
      "очікували 404 not_found",
    ],
  ],
  "rights.own-change": [
    [withBody(isList, inList(unmarked)), "deniedActions.update"],
    [
      withBody((sent) => sent.method === "GET" && isRecord(sent), unmarked),
      "deniedActions.update",
    ],
    [
      withBody(isList, inList(marked({ update: "own", delete: "own" }))),
      "без заборон",
    ],
    [
      swap("PATCH /notes/*", 403, () => refusal(409, "conflict")),
      "очікували 403 forbidden",
    ],
    [swap("DELETE /notes/*", 403, done), "очікували 403 forbidden"],
  ],
  "rights.own-transfer": [
    [
      edit("POST /notes", (body) => ({ ...body, responsibleId: null })),
      "автор запису",
    ],
    [swap("PATCH /notes/*", 422, note), '"responsibleId": "invalid"'],
    [swap("GET /notes/*", 404, note), "очікували 404 not_found"],
  ],
  "rights.server-marks": [
    [
      withBody(
        (sent) => sent.method === "GET" && isRecord(sent),
        marked({ update: "own" }),
      ),
      "без позначки «own»",
    ],
    // Відхиляє кожну зміну, а не підроблену позначку.
    [
      swap("PATCH /notes/*", 200, () => refusal(422, "validation")),
      "очікували 200",
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>

export const TEAM_FLAWS = {
  ...COMPANY_FLAWS,
  ...ADMIN_FLAWS,
  ...ROLE_FLAWS,
  ...RIGHT_FLAWS,
} as const
