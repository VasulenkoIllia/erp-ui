import {
  accepting,
  at,
  edit,
  repeating,
  rows,
} from "./conformance-broken-answers.fixtures"
import {
  instead,
  refusal,
  type Breakage,
  type Flaws,
  type MockScenarioId,
} from "./conformance-broken.fixtures"

/** Вади в шаблонах листів і повторному надсиланні (ADR-0128). */

const CREATE = "POST /message-templates"
const CHANGE = "PATCH /message-templates/*"
const RESEND = "POST /contacts/*/timeline/*/resend"

const LIST = "GET /message-templates"
const TIMELINE = "GET /contacts/*/timeline"

/** Запис шукають лише за `entryId`: яку картку назвав запит, сервер не дивиться. */
const anyRecord = (): Breakage => {
  const isHere = at(RESEND)
  const known = new Map<string, { path: string; text: string }>()
  return async (sent, next) => {
    const response = await next()
    if (!isHere(sent)) return response
    const [, , , , entryId = ""] = sent.path.split("/")
    const first = known.get(entryId)
    if (response.ok) {
      const text = await response.clone().text()
      known.set(entryId, first ?? { path: sent.path, text })
    }
    return first && first.path !== sent.path
      ? new Response(first.text, { status: 200 })
      : response
  }
}

/** Сервер не знає фільтра `kind`. */
const withoutKind: Breakage = (sent, next) => {
  if (!at(LIST)(sent)) return next()
  const search = new URLSearchParams(sent.search)
  search.delete("kind")
  return next({ search })
}

const uniqueName = () => ({ name: crypto.randomUUID() })
const isBroken = ({ subject }: Record<string, unknown>) =>
  String(subject).includes("\n")

const withUnsafeLink = (template: Record<string, unknown>) => ({
  ...template,
  body: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Оплатити",
            marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
          },
        ],
      },
    ],
  },
})

export const MESSAGE_FLAWS = {
  "templates.duplicate": [
    [accepting(CREATE, "name", uniqueName), '"name": "duplicate"'],
    [accepting(CHANGE, "name", uniqueName), '"name": "duplicate"'],
    // Назва одна на всі види шаблонів.
    [
      instead(
        ({ method, path, body }, { status }) =>
          method === "POST" &&
          path === "/message-templates" &&
          body.kind === "email" &&
          status === 201,
        () => refusal(422, "validation"),
      ),
      "очікували 201",
    ],
  ],
  "templates.subject": [
    [
      accepting(CREATE, "subject", { subject: "Без теми" }),
      '"subject": "required"',
    ],
    [
      accepting(CREATE, "subject", { subject: "Рахунок" }, ({ body }) =>
        isBroken(body),
      ),
      '"subject": "invalid"',
    ],
    [
      accepting(CHANGE, "subject", { subject: "Без теми" }),
      '"subject": "required"',
    ],
    [
      accepting(CHANGE, "subject", { subject: "Рахунок" }, ({ body }) =>
        isBroken(body),
      ),
      '"subject": "invalid"',
    ],
  ],
  "templates.body": [
    [accepting(CREATE, "body", { body: "Без тексту" }), '"body": "required"'],
    [accepting(CHANGE, "body", { body: "Без тексту" }), '"body": "required"'],
    [edit(CREATE, withUnsafeLink), "текст без небезпечного посилання"],
    [edit(CHANGE, withUnsafeLink), "текст без небезпечного посилання"],
    // Відмова без назви поля: сервер відхиляє будь-який шаблон, а не посилання.
    [
      instead(
        ({ method, path, body }, { status }) =>
          method === "POST" &&
          path === "/message-templates" &&
          status === 201 &&
          JSON.stringify(body).includes("javascript:"),
        () => refusal(422, "validation"),
      ),
      '"body": "invalid"',
    ],
    // Відповідь очищена, а збережено як прийшло.
    [
      edit("GET /message-templates/*", withUnsafeLink),
      "текст без небезпечного посилання",
    ],
  ],
  "templates.kind": [[withoutKind, "один шаблон виду `reply`"]],
  "timeline.resend": [
    [edit(RESEND, (entry) => ({ ...entry, id: "tl-copy" })), "той самий запис"],
    [
      edit(RESEND, (entry) => ({ ...entry, status: "failed" })),
      "повідомлення в черзі чи надіслане",
    ],
    [
      edit(TIMELINE, ({ data, total }) => ({
        data: rows(data).flatMap((entry) => [
          entry,
          { ...entry, id: "tl-copy" },
        ]),
        total: Number(total) * 2,
      })),
      "одне повідомлення, а не два",
    ],
    [repeating(RESEND, 404), "очікували 404 not_found"],
    [anyRecord(), "очікували 404 not_found"],
  ],
  "timeline.resend-failed": [
    // Відповідь каже «в черзі», а в базі нічого не змінилось.
    [
      edit(TIMELINE, ({ data, ...page }) => ({
        ...page,
        data: rows(data).map((entry) => ({ ...entry, status: "failed" })),
      })),
      "повідомлення в черзі чи надіслане",
    ],
    [
      edit(RESEND, (entry) => ({ ...entry, status: "failed" })),
      "повідомлення в черзі чи надіслане",
    ],
  ],
} as const satisfies Partial<Record<MockScenarioId, Flaws>>
