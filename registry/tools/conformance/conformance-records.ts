/**
 * Запис ресурсу (ADR-0002, ADR-0014, ADR-0111): створення, зміна з версією, конфлікт, видалення й права
 * ролі. Правила на самому записі («свої», заборони, передача) — у `conformance-rights`.
 */
import { FIELD_ERROR_CODES } from "@/lib/api-errors"
import { RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"

import {
  expectError,
  expectFieldError,
  expectRule,
  expectStatus,
  inBatches,
  isKept,
  listOf,
  recordOf,
  type AnyRecord,
  type Reply,
} from "./conformance-http"
import {
  cannotChange,
  query,
  type ResourceBench,
  type ResourceScenario,
} from "./conformance-scenario"

/** Гонку «прочитав, звірив, записав» одна пара запитів здебільшого не ловить. */
const CONCURRENT_ROUNDS = 5
const CONCURRENT_CHANGES = 5
const NUMBER_VALUE = 20

const textOf = (bench: ResourceBench, reply: Reply) =>
  recordOf(reply)[bench.probe.textField]

/** Кожне передане поле збережено: поле, яке сервер мовчки відкинув, людина побачить порожнім. */
function expectKept(
  { probe }: ResourceBench,
  reply: Reply,
  sent: Readonly<Record<string, unknown>>,
  rule: string,
): void {
  const saved: AnyRecord = recordOf(reply)
  for (const [field, value] of Object.entries(sent))
    if (field !== probe.requestField)
      expectRule(
        reply,
        isKept(value, saved[field]),
        `поле ${field} ${rule}: ${JSON.stringify(value)}`,
      )
}

export const RECORD_SCENARIOS = [
  {
    id: "records.create",
    title: "створення — 201 і запис із `id` та `version: 1`, який потім видно",
    norm: "ADR-0002",
    async run(bench) {
      const body = await bench.body(bench.mark())
      const reply = await bench.create(body)
      expectStatus(reply, 201)
      const { id, version } = recordOf(reply)
      expectRule(reply, version === 1, "`version: 1`")
      const saved = await bench.one(id)
      expectStatus(saved, 200)
      for (const answer of [reply, saved])
        expectKept(bench, answer, body, "із тіла запиту")
    },
  },
  {
    id: "records.required",
    title: "порожнє обов'язкове поле — 422 `required` біля поля, а не текст",
    norm: "ADR-0111",
    async run(bench) {
      const { textField, requiredField = textField } = bench.probe
      const { [requiredField]: value, ...rest } = await bench.body(bench.mark())
      void value
      const { required } = FIELD_ERROR_CODES
      const empty = await bench.create({ ...rest, [requiredField]: "" })
      expectFieldError(empty, requiredField, required)
      expectFieldError(await bench.create(rest), requiredField, required)
    },
  },
  {
    id: "records.update",
    title: "зміна — лише передані поля й нова версія",
    norm: "ADR-0002",
    missing: cannotChange,
    async run(bench) {
      const { textField, numberField, nullableField } = bench.probe
      const body = await bench.body(bench.mark(), {
        // Не типові значення: типове сервер відновив би й після затертого поля.
        ...(numberField ? { [numberField]: NUMBER_VALUE } : {}),
        ...(nullableField ? { [nullableField.name]: nullableField.value } : {}),
      })
      const created = await bench.create(body)
      expectStatus(created, 201)
      const before = recordOf(created)
      const text = bench.mark()
      const change = await bench.change(text)
      const reply = await bench.update(before.id, {
        ...change,
        version: before.version,
      })
      expectStatus(reply, 200)
      expectRule(
        reply,
        recordOf(reply).version > before.version,
        "більшу `version`",
      )
      const saved = await bench.one(before.id)
      expectStatus(saved, 200)
      const others = Object.fromEntries(
        Object.entries(body).filter(([field]) => !(field in change)),
      )
      for (const answer of [reply, saved]) {
        expectRule(
          answer,
          textOf(bench, answer) === text,
          `${textField}: «${text}»`,
        )
        expectKept(bench, answer, others, "без змін")
      }
    },
  },
  {
    id: "records.conflict",
    title: "зміна зі старою версією — 409 із чинним записом, дані ті самі",
    norm: "ADR-0002",
    missing: cannotChange,
    async run(bench) {
      const { textField } = bench.probe
      const { id, version } = await bench.created(bench.mark())
      const saved = bench.mark()
      expectStatus(
        await bench.update(id, { ...(await bench.change(saved)), version }),
        200,
      )
      const stale = await bench.update(id, {
        ...(await bench.change(bench.mark())),
        version,
      })
      const { current } = expectError(stale, "conflict")
      const latest = await bench.one(id)
      expectStatus(latest, 200)
      expectRule(
        latest,
        textOf(bench, latest) === saved,
        `${textField}: «${saved}»`,
      )
      // Екран показує «Збережено зараз» із `current`: це повний запис, а не лише `id` з версією.
      expectRule(
        stale,
        (bench.probe.cardSchema ?? bench.probe.schema).safeParse(current)
          .success,
        "`current` — запис за схемою ресурсу",
      )
      const shown = recordOf({ ...stale, body: current })
      expectRule(
        stale,
        shown.id === id && shown.version === recordOf(latest).version,
        "`current` — чинний запис із його `id` та версією",
      )
    },
  },
  {
    id: "records.concurrent",
    title: "одночасні зміни однієї версії: одна проходить, решта — 409",
    norm: "ADR-0002",
    missing: cannotChange,
    async run(bench) {
      let { id, version } = await bench.created(bench.mark())
      for (let round = 0; round < CONCURRENT_ROUNDS; round += 1) {
        const target = { id, version }
        // Пов'язані записи — до гонки: інакше запити розійшлися б у часі.
        const changes = await inBatches(
          Array.from({ length: CONCURRENT_CHANGES }, () => bench.mark()),
          bench.change,
        )
        const replies = await Promise.all(
          changes.map((change) =>
            bench.update(target.id, { ...change, version: target.version }),
          ),
        )
        const [saved, ...refused] = replies.sort((a, b) => a.status - b.status)
        if (!saved) return
        expectStatus(saved, 200)
        for (const reply of refused) expectError(reply, "conflict")
        ;({ id, version } = recordOf(saved))
      }
    },
  },
  {
    id: "records.delete",
    title:
      "видалення — 204; далі запису немає ні в списку, ні за адресою, зміна — 404",
    norm: "ADR-0002",
    missing: ({ permanent }) =>
      permanent ? "записи не видаляють (`permanent`)" : undefined,
    async run(bench) {
      const text = bench.mark()
      const { id, version } = await bench.created(text)
      expectStatus(await bench.remove(id), 204)
      expectError(await bench.one(id), "not_found")
      if (!bench.probe.unchangeable)
        expectError(await bench.update(id, { version }), "not_found")
      expectError(await bench.remove(id), "not_found")
      const list = await bench.list(query({ q: text }))
      expectStatus(list, 200)
      expectRule(list, listOf(list).total === 0, "порожній список")
    },
  },
  {
    id: "records.permanent",
    title: "ресурс без видалення: `DELETE` не проходить, запис є",
    norm: "ADR-0047",
    missing: ({ permanent }) =>
      permanent ? undefined : "записи цього ресурсу видаляють",
    async run(bench) {
      const { id } = await bench.created(bench.mark())
      const { client, companyId } = await bench.session.as("owner")
      // Маршруту може не бути зовсім: тоді й формату помилки кіта у відповіді немає.
      const reply = await client.raw(RESOURCE_ENDPOINTS.remove, {
        companyId: companyId("north"),
        params: { resource: bench.probe.resource, id },
      })
      expectRule(
        reply,
        reply.status >= 400 && reply.status < 500,
        "відмову: на запис посилаються інші документи",
      )
      expectStatus(await bench.one(id), 200)
    },
  },
  {
    id: "records.fixed",
    title: "ресурс без зміни: `PATCH` не проходить, запис той самий",
    norm: "ADR-0073",
    missing: ({ unchangeable }) =>
      unchangeable ? undefined : "записи цього ресурсу змінюють",
    async run(bench) {
      const { resource, requestField = "", nullableField } = bench.probe
      const { id, version } = await bench.created(bench.mark())
      const before = await bench.read(id)
      const { client, companyId } = await bench.session.as("owner")
      // Тіла — справжні: на поле, якого ресурс не знає, відмовив би й сервер, що записи змінює.
      const body = Object.entries(await bench.body(bench.mark()))
      const changes = [
        Object.fromEntries(body.filter(([field]) => field !== requestField)),
        ...(nullableField
          ? [{ [nullableField.name]: nullableField.value }]
          : []),
      ]
      for (const change of changes) {
        const reply = await client.raw(RESOURCE_ENDPOINTS.update, {
          companyId: companyId("north"),
          params: { resource, id },
          body: { ...change, version },
        })
        expectRule(
          reply,
          reply.status >= 400 && reply.status < 500,
          "відмову: запис виправляють дією, а не зміною",
        )
      }
      const saved = await bench.one(id)
      expectStatus(saved, 200)
      expectRule(
        saved,
        isKept(before, recordOf(saved)),
        `той самий запис, version ${String(version)}`,
      )
    },
  },
  {
    id: "records.permissions",
    title:
      "роль без права — 403 раніше за 404, 409 і 422; роль — компанії запиту",
    norm: "RIGHTS-11.2",
    async run(bench) {
      const viewer = { person: "viewer" } as const
      const { id } = await bench.created(bench.mark())
      expectStatus(await bench.one(id, viewer), 200)
      // У «Південь» та сама людина може все: права — компанії запиту, а не типової.
      await bench.created(bench.mark(), {}, { ...viewer, company: "south" })
      // Хибне тіло, невідомий запис і стара версія: людина без права не має про це дізнатись.
      expectError(await bench.create({}, viewer), "forbidden")
      // Запис «Південь»: для «Північ» його немає, а вигляд `id` на цьому сервері справжній.
      const { id: unknown } = await bench.created(
        bench.mark(),
        {},
        { company: "south" },
      )
      for (const target of [unknown, id]) {
        if (!bench.probe.unchangeable)
          expectError(
            await bench.update(target, { version: -1 }, viewer),
            "forbidden",
          )
        if (!bench.probe.permanent)
          expectError(await bench.remove(target, viewer), "forbidden")
      }
      expectError(await bench.list("", { person: "nobody" }), "forbidden")
      expectError(await bench.one(id, { person: "nobody" }), "forbidden")
    },
  },
] as const satisfies readonly ResourceScenario[]
