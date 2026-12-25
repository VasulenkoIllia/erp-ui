/**
 * Документ у закритому періоді (ADR-0069): не створити, не змінити, не видалити й не скасувати, а виняток діє для
 * однієї людини.
 * Дату закривають і повертають помічники `conformance-periods`.
 */
import { AUDIT_ENDPOINTS } from "@/lib/audit"
import { addDays } from "@/lib/dates"
import {
  PERIOD_LOCK_ENDPOINTS,
  PERIOD_LOCKED,
  periodLockSchema,
} from "@/lib/period-lock"
import { JOB_ENDPOINTS, RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"

import { expectOutcome, finished, recordFor } from "./conformance-bulk"
import {
  actWithReason,
  denialsOf,
  documentOf,
  hasAction,
  REASON,
  submitted,
  withoutTrait,
} from "./conformance-graph"
import {
  expectError,
  expectFieldError,
  expectRule,
  expectStatus,
  recordOf,
  type AnyRecord,
  type Reply,
} from "./conformance-http"
import {
  LOCKED_THROUGH,
  lockNow,
  whileExcepted,
  whileLocked,
} from "./conformance-periods"
import {
  query,
  type ResourceBench,
  type ResourceScenario,
} from "./conformance-scenario"
import { askTeam, ROLE_ADDRESSES, withColleague } from "./conformance-team"

const FIRST_OPEN = addDays(LOCKED_THROUGH, 1)
const needs = Object.values(PERIOD_LOCK_ENDPOINTS)
const missing = withoutTrait("isAccounting")

/** Поля дати документа; друга дата — далеко попереду, щоб не заважати. */
const dated = (bench: ResourceBench, date: string) => {
  const { dueField } = documentOf(bench)
  return { date, ...(dueField ? { [dueField]: "2025-03-20" } : {}) }
}

/** Зміну за винятком журнал називає окремою подією: власник бачить, хто працював у закритому періоді. */
async function expectNoted(
  { session, probe }: ResourceBench,
  targetId: string,
): Promise<void> {
  const reply = await askTeam(session, AUDIT_ENDPOINTS.events, {
    query: query({ targetType: probe.resource, targetId }),
  })
  expectStatus(reply, 200)
  const { data } = reply.body as { data: { action: string }[] }
  expectRule(
    reply,
    data.some(({ action }) => action === "period_lock.exception_used"),
    "подію period_lock.exception_used про документ",
  )
}

/** Чернетка закритого періоду: заборонено все, і саме з цієї причини. */
async function expectDraftClosed(
  bench: ResourceBench,
  { id, version }: AnyRecord,
  open: Readonly<Record<string, unknown>>,
): Promise<void> {
  const { permanent } = bench.probe
  const canSubmit = hasAction(bench.probe, "submit")
  const seen = await bench.one(id)
  expectStatus(seen, 200)
  const denials = denialsOf(recordOf(seen))
  const denied = [
    "update",
    ...(permanent ? [] : ["delete"]),
    ...(canSubmit ? ["submit"] : []),
  ]
  expectRule(
    seen,
    denied.every((action) => denials[action] === PERIOD_LOCKED),
    `deniedActions: ${denied.join(", ")} = "${PERIOD_LOCKED}"`,
  )
  expectError(await bench.update(id, { ...open, version }), "forbidden")
  if (canSubmit)
    expectError(await bench.act({ id, version }, "submit"), "forbidden")
  if (!permanent) expectError(await bench.remove(id), "forbidden")
}

/** Проведений документ закритого періоду: виправляють його сторно, і воно вже у відкритому. */
async function expectOnlyReversal(
  bench: ResourceBench,
  closed: AnyRecord,
): Promise<void> {
  const canCancel = hasAction(bench.probe, "cancel")
  const seen = await bench.one(closed.id)
  expectStatus(seen, 200)
  const denials = denialsOf(recordOf(seen))
  expectRule(
    seen,
    (!canCancel || denials.cancel === PERIOD_LOCKED) &&
      denials.reverse === undefined,
    `deniedActions.cancel = "${PERIOD_LOCKED}", сторно без заборони`,
  )
  if (canCancel)
    expectError(await actWithReason(bench, closed, "cancel"), "forbidden")
  if (!hasAction(bench.probe, "reverse")) return
  const reply = await actWithReason(bench, closed, "reverse")
  expectStatus(reply, 201)
  expectRule(
    reply,
    String(recordOf(reply).date) > LOCKED_THROUGH,
    "дату сторно у відкритому періоді",
  )
}

export const DOCUMENT_PERIOD_SCENARIOS = [
  {
    id: "period.document",
    title:
      "документ закритого періоду не створюють, не змінюють, не видаляють і не скасовують; сторно — можна, датою сьогодні",
    norm: "ADR-0069",
    needs,
    missing,
    async run(bench) {
      const { isBornSubmitted } = documentOf(bench)
      const locked = dated(bench, LOCKED_THROUGH)
      const open = dated(bench, FIRST_OPEN)
      const closed = await submitted(bench, locked)
      const draft = isBornSubmitted
        ? undefined
        : await bench.created(bench.mark(), locked)
      await whileLocked(bench.session, async () => {
        const refused = (reply: Reply) => {
          expectFieldError(reply, "date", PERIOD_LOCKED)
        }
        refused(await bench.create(await bench.body(bench.mark(), locked)))
        // Останній закритий день — ще закритий, наступний — уже ні.
        const next = await bench.created(bench.mark(), open)
        if (draft) {
          const { version } = next
          refused(await bench.update(next.id, { ...locked, version }))
          await expectDraftClosed(bench, draft, open)
        }
        await expectOnlyReversal(bench, closed)
      })
    },
  },
  {
    id: "period.bulk",
    title:
      "масова дія над документом закритого періоду — невдача `period_locked`, документ лишається",
    norm: "ADR-0069",
    needs: [...needs, RESOURCE_ENDPOINTS.bulk, JOB_ENDPOINTS.one],
    missing: (probe) =>
      missing(probe) ??
      (probe.bulk?.length
        ? undefined
        : "масових дій в описі ресурсу немає (`bulk`)"),
    async run(bench) {
      const locked = dated(bench, LOCKED_THROUGH)
      const records: { action: string; record: AnyRecord }[] = []
      for (const action of bench.probe.bulk ?? [])
        records.push({ action, record: await recordFor(bench, action, locked) })
      await whileLocked(bench.session, async () => {
        for (const { action, record } of records) {
          const { id, version } = record
          const body = { ids: [id], reason: REASON }
          expectOutcome(await finished(bench, action, body), 0, {
            [id]: PERIOD_LOCKED,
          })
          const seen = await bench.one(id)
          expectStatus(seen, 200)
          expectRule(
            seen,
            recordOf(seen).version === version,
            `документ без змін після масової дії ${action}: version ${String(version)}`,
          )
        }
      })
    },
  },
  {
    id: "period.exception",
    title:
      "виняток діє лише для своєї людини, а кожна зміна за ним — у журналі",
    norm: "ADR-0069",
    needs: [...needs, ...ROLE_ADDRESSES, AUDIT_ENDPOINTS.events],
    missing,
    async run(bench) {
      const { session, probe } = bench
      const locked = dated(bench, LOCKED_THROUGH)
      const rights = ["read", "create"].map(
        (action) => `${probe.resource}:${action}`,
      )
      const attempt = async (person: "owner" | "colleague") =>
        bench.create(await bench.body(bench.mark(), locked), { person })
      await withColleague(session, rights, () =>
        whileLocked(session, async () => {
          expectFieldError(await attempt("colleague"), "date", PERIOD_LOCKED)
          await whileExcepted(session, async () => {
            const created = await attempt("colleague")
            expectStatus(created, 201)
            expectFieldError(await attempt("owner"), "date", PERIOD_LOCKED)
            await expectNoted(bench, recordOf(created).id)
          })
          expectFieldError(await attempt("colleague"), "date", PERIOD_LOCKED)
        }),
      )
    },
  },
  {
    id: "period.company",
    title: "закритий період однієї компанії не зачіпає іншої",
    norm: "RIGHTS-2.4",
    needs,
    missing,
    async run(bench) {
      const { session } = bench
      const south = { company: "south" } as const
      const before = await lockNow(session, "south")
      await whileLocked(session, async () => {
        const reply = await askTeam(session, PERIOD_LOCK_ENDPOINTS.one, south)
        expectStatus(reply, 200)
        expectRule(
          reply,
          periodLockSchema.parse(reply.body).lockedThrough ===
            before.lockedThrough,
          `lockedThrough іншої компанії без змін: ${String(before.lockedThrough)}`,
        )
        const locked = dated(bench, LOCKED_THROUGH)
        expectStatus(
          await bench.create(
            await bench.body(bench.mark(), locked, "south"),
            south,
          ),
          201,
        )
      })
    },
  },
] as const satisfies readonly ResourceScenario[]
