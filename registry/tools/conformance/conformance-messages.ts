/**
 * Листи (ADR-0128): шаблони й готові відповіді компанії та «Надіслати ще раз» у стрічці. Шаблон підставляють у лист
 * клієнту, тож хибна тема чи небезпечне посилання в ньому — уже не помилка форми.
 */
import { FIELD_ERROR_CODES } from "@/lib/api-errors"
import {
  MESSAGE_TEMPLATES,
  messageTemplateSchema,
} from "@/lib/message-templates"
import { richTextFromPlain } from "@/lib/rich-text"
import { TIMELINE_ENDPOINTS, timelineEntrySchema } from "@/lib/timeline"

import type { ResourceProbe } from "./conformance-driver"
import {
  ConformanceSkip,
  expectError,
  expectFieldError,
  expectRule,
  expectStatus,
  fail,
  listOf,
  recordOf,
  type Reply,
} from "./conformance-http"
import {
  query,
  type ResourceBench,
  type ResourceScenario,
} from "./conformance-scenario"

const REPLY_TEXT = "Дякуємо за замовлення."
const { duplicate, invalid, required } = FIELD_ERROR_CODES

/** Опис ресурсу `message-templates` для драйвера: правила списку, запису й прав ідуть на ньому, як на решті. */
export const messageTemplateProbe = {
  resource: MESSAGE_TEMPLATES,
  schema: messageTemplateSchema,
  textField: "name",
  nullableField: { name: "language", value: "en" },
  create: (name: string) => ({
    kind: "reply",
    name,
    resource: null,
    language: null,
    subject: "",
    body: richTextFromPlain(REPLY_TEXT),
  }),
} satisfies ResourceProbe

const missing = ({ resource }: ResourceProbe) =>
  resource === MESSAGE_TEMPLATES ? undefined : "ресурс не `message-templates`"

const letter = { kind: "email", subject: "Рахунок {number}" } as const

/** Перенос у темі дописав би в лист заголовок. */
const HEADER_INJECTION = "Рахунок\r\nBcc: other@erp-ui.example"
const UNSAFE_LINK = "javascript:alert(1)"
const unsafeBody = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "Оплатити",
          marks: [{ type: "link", attrs: { href: UNSAFE_LINK } }],
        },
      ],
    },
  ],
}

/** Небезпечне посилання: сервер або відхилив текст біля поля (ADR-0052), або зберіг без нього. */
async function expectCleaned(
  bench: ResourceBench,
  reply: Reply,
  status: 200 | 201,
) {
  if (reply.status === 422) {
    expectFieldError(reply, "body", invalid)
    return
  }
  expectStatus(reply, status)
  expectSafe(reply)
  const saved = await bench.one(recordOf(reply).id)
  expectStatus(saved, 200)
  expectSafe(saved)
}

const expectSafe = (reply: Reply) => {
  expectRule(
    reply,
    !JSON.stringify(reply.body).includes(UNSAFE_LINK),
    "текст без небезпечного посилання",
  )
}

const noTimeline = ({ timeline }: ResourceProbe) =>
  timeline ? undefined : "в описі ресурсу немає `timeline`"

/** Той самий запис, що вже в черзі чи надісланий. */
function expectSending(reply: Reply, id: string) {
  expectStatus(reply, 200)
  const entry = timelineEntrySchema.parse(reply.body)
  if (entry.kind !== "message" || entry.id !== id)
    fail(reply, `той самий запис ${id}`)
  expectRule(
    reply,
    entry.status !== "failed",
    "повідомлення в черзі чи надіслане",
  )
}

/**
 * Повідомлення з цим текстом у стрічці — одне: повтор не додав другого. Рахуємо за текстом: до нового запису
 * сервер міг і сам написати листа.
 */
function expectSingle(reply: Reply, mark: string): { status?: unknown } {
  expectStatus(reply, 200)
  const { data } = reply.body as { data: { status?: unknown }[] }
  const found = data.filter((entry) => JSON.stringify(entry).includes(mark))
  const [entry] = found
  if (!entry || found.length > 1) fail(reply, "одне повідомлення, а не два")
  return entry
}

/** Адреси стрічки одного запису: `entryId` у шляху звичайний запит ресурсу не має. */
async function timelineOf(bench: ResourceBench, id: string) {
  const { resource } = bench.probe
  const { client, companyId } = await bench.session.as("owner")
  const params = { resource, id }
  const north = { companyId: companyId("north") }
  return {
    post: async (kind: "note" | "message", text = bench.mark()) => {
      const reply = await client.send(TIMELINE_ENDPOINTS.post, {
        ...north,
        params,
        body: {
          requestId: crypto.randomUUID(),
          kind,
          body: richTextFromPlain(text),
        },
      })
      expectStatus(reply, 201)
      return timelineEntrySchema.parse(reply.body)
    },
    resend: (entryId: string, company: "north" | "south" = "north") =>
      client.send(TIMELINE_ENDPOINTS.resend, {
        companyId: companyId(company),
        params: { ...params, entryId },
      }),
    messages: () =>
      client.send(TIMELINE_ENDPOINTS.list, {
        ...north,
        params,
        query: "kind=message",
      }),
  }
}

export const MESSAGE_SCENARIOS = [
  {
    id: "templates.duplicate",
    title:
      "назва шаблону не повторюється серед свого виду в компанії: 422 `duplicate` біля назви",
    norm: "ADR-0128",
    missing,
    async run(bench) {
      const name = bench.mark()
      await bench.created(name)
      const again = await bench.create(await bench.body(name))
      expectFieldError(again, "name", duplicate)
      // Лист і готова відповідь з однією назвою чи шаблон іншої компанії — не повтор.
      await bench.created(name, letter)
      await bench.created(name, {}, { company: "south" })
      const { id, version } = await bench.created(bench.mark())
      expectFieldError(
        await bench.update(id, { name, version }),
        "name",
        duplicate,
      )
    },
  },
  {
    id: "templates.subject",
    title: "лист без теми чи з переносом рядка в темі — 422 біля теми",
    norm: "ADR-0128",
    missing,
    async run(bench) {
      const withSubject = async (subject: string) =>
        bench.create(await bench.body(bench.mark(), { ...letter, subject }))
      expectFieldError(await withSubject(""), "subject", required)
      expectFieldError(await withSubject(HEADER_INJECTION), "subject", invalid)
      const { id, version } = await bench.created(bench.mark(), letter)
      for (const [subject, code] of [
        ["", required],
        [HEADER_INJECTION, invalid],
      ] as const)
        expectFieldError(
          await bench.update(id, { subject, version }),
          "subject",
          code,
        )
    },
  },
  {
    id: "templates.body",
    title:
      "порожній текст — 422; небезпечного посилання в збереженому шаблоні немає",
    norm: "ADR-0128",
    missing,
    async run(bench) {
      const empty = { type: "doc", content: [] }
      expectFieldError(
        await bench.create(await bench.body(bench.mark(), { body: empty })),
        "body",
        required,
      )
      await expectCleaned(
        bench,
        await bench.create(
          await bench.body(bench.mark(), { body: unsafeBody }),
        ),
        201,
      )
      const { id, version } = await bench.created(bench.mark())
      expectFieldError(
        await bench.update(id, { body: empty, version }),
        "body",
        required,
      )
      await expectCleaned(
        bench,
        await bench.update(id, { body: unsafeBody, version }),
        200,
      )
    },
  },
  {
    id: "templates.kind",
    title: "фільтр `kind`: у переліку листів готових відповідей немає",
    norm: "ADR-0128",
    missing,
    async run(bench) {
      const mark = bench.mark()
      await bench.created(mark)
      await bench.created(mark, letter)
      for (const kind of ["reply", "email"]) {
        const reply = await bench.list(query({ q: mark, kind }))
        expectStatus(reply, 200)
        const kinds = listOf(reply).data.map((row) => row.kind)
        expectRule(
          reply,
          kinds.length === 1 && kinds[0] === kind,
          `один шаблон виду \`${kind}\``,
        )
      }
    },
  },
  {
    id: "timeline.resend",
    title:
      "«Надіслати ще раз» не шле вдруге того, що в черзі чи надіслано; нотатка, інший запис і інша компанія — 404",
    norm: "ADR-0128",
    needs: [TIMELINE_ENDPOINTS.post, TIMELINE_ENDPOINTS.resend],
    missing: noTimeline,
    async run(bench) {
      const { id } = await bench.created(bench.mark())
      const { id: otherId } = await bench.created(bench.mark())
      const { post, resend, messages } = await timelineOf(bench, id)
      const mark = bench.mark()
      const message = await post("message", mark)
      // Двоє натиснули разом.
      for (const reply of await Promise.all([
        resend(message.id),
        resend(message.id),
      ]))
        expectSending(reply, message.id)
      expectSingle(await messages(), mark)
      const note = await post("note")
      expectError(await resend(note.id), "not_found")
      expectError(await resend(message.id, "south"), "not_found")
      // `entryId` справжній, а запис в адресі інший: сервер, що шукає лише за `entryId`, надіслав би чужий лист.
      const other = await timelineOf(bench, otherId)
      expectError(await other.resend(message.id), "not_found")
    },
  },
  {
    id: "timeline.resend-failed",
    title:
      "«Надіслати ще раз» повертає «Не надіслано» в чергу: той самий запис, без другого повідомлення",
    norm: "ADR-0128",
    needs: [TIMELINE_ENDPOINTS.post, TIMELINE_ENDPOINTS.resend],
    missing: noTimeline,
    async run(bench) {
      const { failMessage } = bench.session.driver
      if (!failMessage)
        throw new ConformanceSkip(
          "драйвер не вміє зробити повідомлення не надісланим (`failMessage`)",
        )
      const { resource } = bench.probe
      const { id } = await bench.created(bench.mark())
      const { post, resend, messages } = await timelineOf(bench, id)
      const mark = bench.mark()
      const message = await post("message", mark)
      await failMessage({ resource, recordId: id, entryId: message.id })
      const failed = await messages()
      expectRule(
        failed,
        expectSingle(failed, mark).status === "failed",
        "повідомлення `failed` після `failMessage` драйвера",
      )
      for (const reply of await Promise.all([
        resend(message.id),
        resend(message.id),
      ]))
        expectSending(reply, message.id)
      const list = await messages()
      // Відповідь каже «в черзі», а в базі стан той самий: наступне натискання надіслало б ще раз.
      expectRule(
        list,
        expectSingle(list, mark).status !== "failed",
        "повідомлення в черзі чи надіслане",
      )
    },
  },
] as const satisfies readonly ResourceScenario[]
