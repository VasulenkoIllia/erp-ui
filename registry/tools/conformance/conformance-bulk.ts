/**
 * Масові дії (ADR-0018, ADR-0066): задача сервера над вибором, право й компанія кожного запису окремо. Підсумок
 * задачі звіряється з самими записами: задача, що звітує про відмову, а запис видалила, — теж вада.
 */
import { isJobActive, jobSchema, jobStartedSchema, type Job } from "@/lib/jobs"
import { JOB_ENDPOINTS, RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"

import type { ResourceProbe } from "./conformance-driver"
import {
  hasAction,
  readyFor,
  REASON,
  reasonOf,
  submitted,
} from "./conformance-graph"
import {
  expectError,
  expectFieldError,
  expectRule,
  expectStatus,
  inBatches,
  listOf,
  recordOf,
  type AnyRecord,
  type Reply,
} from "./conformance-http"
import {
  query,
  type ResourceBench,
  type ResourceScenario,
  type Where,
} from "./conformance-scenario"
import { ownActions, withActionRight } from "./conformance-rights"
import { askTeam, ROLE_ADDRESSES, withColleague } from "./conformance-team"

const POLL_MS = 200
const JOB_TIMEOUT_MS = 30_000
const needsBulk = [RESOURCE_ENDPOINTS.bulk, JOB_ENDPOINTS.one] as const
/** Більше за типову сторінку списку: вибір за фільтром — усі записи, а не перша сторінка. */
const FILTERED_RECORDS = 30
const south = { company: "south" } as const
const colleague = { person: "colleague" } as const
const viewer = { person: "viewer" } as const

const withoutBulk =
  (action: string) =>
  ({ bulk }: ResourceProbe) =>
    bulk?.includes(action)
      ? undefined
      : `масової дії \`${action}\` в описі ресурсу немає (\`bulk\`)`

const start = (
  bench: ResourceBench,
  action: string,
  body: unknown,
  where?: Where,
) => bench.send(RESOURCE_ENDPOINTS.bulk, { ...where, action, body })

const readJob = (bench: ResourceBench, id: string, where: Where = {}) =>
  askTeam(bench.session, JOB_ENDPOINTS.one, {
    ...(where.person ? { person: where.person } : {}),
    ...(where.company ? { company: where.company } : {}),
    params: { id },
  })

interface Outcome {
  readonly reply: Reply
  readonly job: Job
}

/** Масова дія від початку до кінця: 202, опитування, підсумок задачі. */
export async function finished(
  bench: ResourceBench,
  action: string,
  body: unknown,
  where?: Where,
): Promise<Outcome> {
  const started = await start(bench, action, body, where)
  expectStatus(started, 202)
  const { jobId } = jobStartedSchema.parse(started.body)
  const deadline = Date.now() + JOB_TIMEOUT_MS
  for (;;) {
    const reply = await readJob(bench, jobId, where)
    expectStatus(reply, 200)
    const job = jobSchema.parse(reply.body)
    if (!isJobActive(job)) return { reply, job }
    expectRule(
      reply,
      Date.now() < deadline,
      `задачу, виконану за ${String(JOB_TIMEOUT_MS / 1_000)} с`,
    )
    await new Promise((resolve) => setTimeout(resolve, POLL_MS))
  }
}

/** Скільки вдалося й невдачі за кодами: `id` запису — у групі зі своєю причиною. */
export function expectOutcome(
  { reply, job }: Outcome,
  succeeded: number,
  failures: Readonly<Record<string, string>>,
): void {
  expectRule(
    reply,
    job.status === "done" &&
      job.succeeded === succeeded &&
      job.failed === Object.keys(failures).length,
    `done, вдалося ${String(succeeded)}, не вдалося ${String(Object.keys(failures).length)}`,
  )
  for (const [id, code] of Object.entries(failures))
    expectRule(
      reply,
      job.failures.some(
        (group) =>
          group.code === code && group.items.some((item) => item.id === id),
      ),
      `невдачу "${code}" для ${id}`,
    )
}

/** Запис, над яким масову дію вже можна виконати; `delete` — не дія графа, їй досить нового. */
export const recordFor = (
  bench: ResourceBench,
  action: string,
  extra?: Readonly<Record<string, unknown>>,
): Promise<AnyRecord> =>
  hasAction(bench.probe, action)
    ? readyFor(bench, action, extra)
    : bench.created(bench.mark(), extra)

export const BULK_SCENARIOS = [
  {
    id: "bulk.delete",
    title:
      "масове видалення: чернетки видалено, проведений — `submitted`, запис іншої компанії — `not_found`",
    norm: "ADR-0066",
    needs: needsBulk,
    missing: withoutBulk("delete"),
    async run(bench) {
      const mark = bench.mark()
      const drafts = [
        await bench.created(`${mark} 1`),
        await bench.created(`${mark} 2`),
      ]
      const foreign = await bench.created(mark, {}, south)
      const closed = bench.probe.document ? await submitted(bench) : undefined
      const ids = [...drafts, foreign, ...(closed ? [closed] : [])].map(
        ({ id }) => id,
      )
      expectOutcome(await finished(bench, "delete", { ids }), drafts.length, {
        [foreign.id]: "not_found",
        ...(closed ? { [closed.id]: "submitted" } : {}),
      })
      for (const { id } of drafts) expectError(await bench.one(id), "not_found")
      expectStatus(await bench.one(foreign.id, south), 200)
      if (closed) expectStatus(await bench.one(closed.id), 200)
    },
  },
  {
    id: "bulk.filter",
    title:
      "вибір за фільтром — усі записи фільтра в компанії запиту, а не перша сторінка, крім знятих",
    norm: "ADR-0018",
    needs: needsBulk,
    missing: withoutBulk("delete"),
    async run(bench) {
      const mark = bench.mark()
      const foreign = await bench.created(mark, {}, south)
      const kept = await bench.created(`${mark} знятий`)
      const marks = Array.from(
        { length: FILTERED_RECORDS },
        (_, index) => `${mark} ${String(index)}`,
      )
      await inBatches(marks, (text) => bench.created(text))
      expectOutcome(
        await finished(bench, "delete", {
          filter: { q: mark },
          exclude: [kept.id],
        }),
        FILTERED_RECORDS,
        {},
      )
      const left = await bench.list(query({ q: mark }))
      expectStatus(left, 200)
      expectRule(
        left,
        listOf(left).total === 1 && listOf(left).data[0]?.id === kept.id,
        `лише знятий із вибору запис ${kept.id}`,
      )
      expectStatus(await bench.one(foreign.id, south), 200)
    },
  },
  {
    id: "bulk.transition",
    title:
      "масова дія графа — над кожним документом: чого не можна зі статусу, те невдача; причина одна на всі",
    norm: "ADR-0066",
    needs: needsBulk,
    missing: withoutBulk("cancel"),
    async run(bench) {
      const issued = await submitted(bench)
      const draft = await bench.created(bench.mark())
      const other = await submitted(bench, {}, south)
      const ids = [issued.id, draft.id, other.id]
      if (reasonOf(bench, "cancel") === "required")
        expectFieldError(
          await start(bench, "cancel", { ids }),
          "reason",
          "required",
        )
      expectOutcome(
        await finished(bench, "cancel", { ids, reason: REASON }),
        1,
        { [draft.id]: "transition_not_allowed", [other.id]: "not_found" },
      )
      for (const [id, docStatus, where] of [
        [issued.id, "cancelled", {}],
        [draft.id, "draft", {}],
        [other.id, "submitted", south],
      ] as const) {
        const seen = await bench.one(id, where)
        expectStatus(seen, 200)
        expectRule(
          seen,
          recordOf(seen).docStatus === docStatus,
          `docStatus "${docStatus}" після масової дії`,
        )
      }
    },
  },
  {
    id: "bulk.rights",
    title:
      "кожна масова дія без права чи членства — 403, порожній вибір — 422, задача іншої людини чи компанії — 404",
    norm: "RIGHTS-11.7",
    needs: needsBulk,
    missing: withoutBulk("delete"),
    async run(bench) {
      const { id } = await bench.created(bench.mark())
      const outsider = await bench.outsider()
      for (const action of bench.probe.bulk ?? [])
        for (const where of [viewer, outsider])
          expectError(
            await start(bench, action, { ids: [id], reason: REASON }, where),
            "forbidden",
          )
      expectStatus(await bench.one(id), 200)
      expectError(await start(bench, "delete", { ids: [] }), "validation")
      const started = await start(bench, "delete", { ids: [id] })
      expectStatus(started, 202)
      const { jobId } = jobStartedSchema.parse(started.body)
      expectStatus(await readJob(bench, jobId), 200)
      for (const where of [viewer, south])
        expectError(await readJob(bench, jobId, where), "not_found")
    },
  },
  {
    id: "bulk.action-right",
    title:
      "масову дію відкриває саме її право, а задачі іншої людини не видно й тому, хто таке право має",
    norm: "RIGHTS-11.7",
    needs: [...needsBulk, ...ROLE_ADDRESSES],
    missing: ({ bulk }) =>
      bulk?.length ? undefined : "масових дій в описі ресурсу немає (`bulk`)",
    async run(bench) {
      for (const action of bench.probe.bulk ?? []) {
        const [record, other] = [
          await recordFor(bench, action),
          await recordFor(bench, action),
        ]
        const body = ({ id }: AnyRecord) => ({ ids: [id], reason: REASON })
        await withActionRight(bench, action, async (isAllowed) => {
          if (!isAllowed) {
            expectError(
              await start(bench, action, body(record), colleague),
              "forbidden",
            )
            return
          }
          expectOutcome(
            await finished(bench, action, body(record), colleague),
            1,
            {},
          )
          const started = await start(bench, action, body(other))
          expectStatus(started, 202)
          const { jobId } = jobStartedSchema.parse(started.body)
          expectError(await readJob(bench, jobId, colleague), "not_found")
        })
      }
    },
  },
  {
    id: "bulk.own",
    title:
      "право лише на «свої» діє й над вибором: чужий запис лишається — і названий, і знайдений фільтром",
    norm: "RIGHTS-11.4",
    needs: [...needsBulk, ...ROLE_ADDRESSES],
    missing: withoutBulk("delete"),
    async run(bench) {
      await ownActions(bench, "delete")
      const rights = ["read", "create", "delete:own"].map(
        (right) => `${bench.probe.resource}:${right}`,
      )
      await withColleague(bench.session, rights, async () => {
        const mark = bench.mark()
        const foreign = await bench.created(mark)
        for (const choose of [
          (id: string) => ({ ids: [id, foreign.id] }),
          () => ({ filter: { q: mark } }),
        ]) {
          const { id } = await bench.created(mark, {}, colleague)
          expectOutcome(
            await finished(bench, "delete", choose(id), colleague),
            1,
            { [foreign.id]: "forbidden" },
          )
          expectError(await bench.one(id), "not_found")
          expectStatus(await bench.one(foreign.id), 200)
        }
      })
    },
  },
] as const satisfies readonly ResourceScenario[]
