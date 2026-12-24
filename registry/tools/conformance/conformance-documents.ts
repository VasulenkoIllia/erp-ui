/**
 * Життєвий цикл документа (ADR-0057): нова чернетка, проведення, порядок відмов, право на кожну дію, скасування,
 * виправлена копія й сторно. Йде для кожного ресурсу з `document` в описі; одночасні дії — `conformance-concurrent`,
 * документ на підставі — `conformance-creates`, потік — `conformance-links`.
 */
import { addDays, todayIn } from "@/lib/dates"
import { RECORD_DENIAL_REASONS } from "@/lib/record-access"

import {
  actWithReason,
  denialsOf,
  documentOf,
  hasAction,
  linesOf,
  readyFor,
  REASON,
  reasonOf,
  withoutActions,
} from "./conformance-graph"
import {
  expectError,
  expectFieldError,
  expectRule,
  expectSaved,
  expectStatus,
  isKept,
  recordOf,
  type AnyRecord,
  type Reply,
} from "./conformance-http"
import { withActionRight } from "./conformance-rights"
import type { ResourceBench, ResourceScenario } from "./conformance-scenario"
import { ROLE_ADDRESSES } from "./conformance-team"

const REASON_TOO_LONG = "п".repeat(501)

const hasNumber = ({ number }: AnyRecord) =>
  typeof number === "string" && number.length > 0

/** Проведений і скасований документ не змінюють і не видаляють: позначка й відмова 403. */
async function expectClosed(
  bench: ResourceBench,
  { id }: AnyRecord,
  reason: "submitted" | "cancelled",
): Promise<void> {
  const { unchangeable, permanent } = bench.probe
  const seen = await bench.one(id)
  expectStatus(seen, 200)
  const record = recordOf(seen)
  const denials = denialsOf(record)
  expectRule(
    seen,
    record.docStatus === reason &&
      (unchangeable || denials.update === reason) &&
      (permanent || denials.delete === reason),
    `docStatus "${reason}" і позначки update та delete з кодом "${reason}"`,
  )
  // Версія хибна навмисно: заборона стану — раніше за 409.
  if (!unchangeable)
    expectError(
      await bench.update(id, { version: record.version + 1 }),
      "forbidden",
    )
  if (!permanent) expectError(await bench.remove(id), "forbidden")
}

const cancel = withoutActions("cancel")

export const DOCUMENT_SCENARIOS = [
  {
    id: "documents.new",
    title:
      "новий документ — чернетка без номера; стан і номер із тіла не беруться",
    norm: "ADR-0057",
    async run(bench) {
      const { isBornSubmitted, transitions } = documentOf(bench)
      const first =
        transitions.find(({ id }) => id === "submit") ?? transitions[0]
      const text = bench.mark()
      const forged = {
        docStatus: isBornSubmitted ? "draft" : "submitted",
        status: first?.to,
        number: "ПІДРОБКА-1",
        amendedFrom: "чужий",
      }
      const reply = await bench.create(await bench.body(text, forged))
      // Відхилити зайві поля цілком сервер теж може (ADR-0112).
      const record =
        reply.status === 422 ? await bench.created(text) : recordOf(reply)
      const check = (answer: Reply, saved: AnyRecord) => {
        expectRule(
          answer,
          isBornSubmitted
            ? saved.docStatus === "submitted" &&
                hasNumber(saved) &&
                saved.number !== forged.number
            : saved.docStatus === "draft" &&
                saved.number === null &&
                first?.from.includes(String(saved.status)) === true,
          isBornSubmitted
            ? "проведений документ із номером серії"
            : 'docStatus "draft", number null і статус чернетки',
        )
        expectRule(
          answer,
          saved.amendedFrom == null,
          "порожнє `amendedFrom`: зв'язки веде сервер",
        )
      }
      check(reply, record)
      if (!bench.probe.unchangeable) await bench.changedDespite(record, forged)
      const seen = await bench.one(record.id)
      expectStatus(seen, 200)
      check(seen, recordOf(seen))
    },
  },
  {
    id: "documents.submit",
    title:
      "проведення дає статус, номер і нову версію; далі документ не змінюють і не видаляють",
    norm: "ADR-0057",
    missing: withoutActions("submit"),
    async run(bench) {
      const { transitions } = documentOf(bench)
      const draft = await readyFor(bench, "submit")
      const reply = await bench.act(draft, "submit")
      expectSaved(reply)
      const record = recordOf(reply)
      const to = transitions.find(({ id }) => id === "submit")?.to
      expectRule(
        reply,
        record.id === draft.id &&
          record.docStatus === "submitted" &&
          record.status === to &&
          hasNumber(record) &&
          record.version > draft.version,
        `той самий документ: docStatus "submitted", статус "${String(to)}", номер і більша version`,
      )
      await expectClosed(bench, record, "submitted")
    },
  },
  {
    id: "documents.checks",
    title:
      "порядок відмов дії: право 403, запис 404, версія 409, перехід 422, причина 422",
    norm: "ADR-0057",
    missing: cancel,
    async run(bench) {
      const record = await readyFor(bench, "cancel")
      const { id, version } = record
      // Кожен запит має ще й пізнішу ваду: сервер мусить назвати першу за порядком.
      const stale = { id, version: version + 1 }
      expectError(
        await bench.act(stale, "cancel", {}, { person: "viewer" }),
        "forbidden",
      )
      expectError(
        await bench.act(stale, "cancel", {}, { company: "south" }),
        "not_found",
      )
      const conflict = await bench.act(stale, "cancel")
      const { current } = expectError(conflict, "conflict")
      expectRule(
        conflict,
        isKept({ id, version }, current),
        "`current` — чинний документ із його `id` та версією",
      )
      const isRequired = reasonOf(bench, "cancel") === "required"
      for (const [reason, code] of [
        ...(isRequired
          ? ([
              [undefined, "required"],
              ["   ", "required"],
            ] as const)
          : []),
        [REASON_TOO_LONG, "too_long"],
      ] as const)
        expectFieldError(
          await bench.act(record, "cancel", { reason }),
          "reason",
          code,
        )
      expectRule(
        conflict,
        (await bench.read(id)).version === version,
        `документ після відмов без змін: version ${String(version)}`,
      )
      const cancelled = await bench.ran(record, "cancel", { reason: REASON })
      expectError(
        await bench.act(cancelled, "cancel"),
        "transition_not_allowed",
      )
    },
  },
  {
    id: "documents.rights",
    title:
      "кожна дія документа потребує свого права й членства: без них — 403, документ без змін",
    norm: "ADR-0057",
    async run(bench) {
      const { transitions, creates } = documentOf(bench)
      const outsider = await bench.outsider()
      for (const { id: action } of transitions) {
        const { id, version } = await readyFor(bench, action)
        // Дія, що створює інший документ, відповіла б його схемою.
        const record = creates?.[action]?.schema ?? bench.probe.cardSchema
        for (const where of [{ person: "viewer" } as const, outsider])
          expectError(
            await bench.act(
              { id, version },
              action,
              { reason: REASON },
              { ...where, ...(record ? { record } : {}) },
            ),
            "forbidden",
          )
        const seen = await bench.one(id)
        expectStatus(seen, 200)
        expectRule(
          seen,
          recordOf(seen).version === version,
          `документ без змін після відмови в дії ${action}: version ${String(version)}`,
        )
      }
    },
  },
  {
    id: "documents.action-right",
    title:
      "дію відкриває саме її право: решти прав ресурсу замало, а з ним одним вона йде",
    norm: "ADR-0057",
    needs: ROLE_ADDRESSES,
    async run(bench) {
      const { transitions, creates } = documentOf(bench)
      for (const { id: action, creates: target } of transitions) {
        const record = await readyFor(bench, action)
        const schema = creates?.[action]?.schema
        // Документ, якого немає в описі, `documents.creates` назве в підсумку.
        if (target && !schema) continue
        await withActionRight(
          bench,
          action,
          async (isAllowed) => {
            const reply = await actWithReason(bench, record, action, {
              person: "colleague",
              ...(schema ? { record: schema } : {}),
            })
            if (isAllowed) expectSaved(reply)
            else expectError(reply, "forbidden")
          },
          target ? [`${target}:create`] : [],
        )
      }
    },
  },
  {
    id: "documents.cancel",
    title: "скасований документ лишає номер, його не змінюють і не видаляють",
    norm: "ADR-0057",
    missing: cancel,
    async run(bench) {
      const record = await readyFor(bench, "cancel")
      const reply = await actWithReason(bench, record, "cancel")
      expectSaved(reply)
      const cancelled = recordOf(reply)
      expectRule(
        reply,
        cancelled.docStatus === "cancelled" &&
          hasNumber(record) &&
          cancelled.number === record.number,
        `docStatus "cancelled" і той самий номер ${String(record.number)}`,
      )
      await expectClosed(bench, cancelled, "cancelled")
    },
  },
  {
    id: "documents.amend",
    title:
      "виправлення — нова чернетка-копія без номера; друга — 403, доки першу не видалено",
    norm: "ADR-0066",
    missing: withoutActions("amend"),
    async run(bench) {
      const { totalField } = documentOf(bench)
      const { textField, permanent } = bench.probe
      const original = await readyFor(bench, "amend")
      const reply = await bench.act(original, "amend")
      expectStatus(reply, 201)
      const copy = recordOf(reply)
      expectRule(
        reply,
        copy.id !== original.id &&
          copy.docStatus === "draft" &&
          copy.number === null &&
          copy.amendedFrom === original.id,
        `нову чернетку без номера з amendedFrom "${original.id}"`,
      )
      expectRule(
        reply,
        copy[textField] === original[textField] &&
          copy[totalField] === original[totalField] &&
          isKept(linesOf(original), linesOf(copy)),
        `у копії ті самі ${textField}, рядки й ${totalField}`,
      )
      const marked = await bench.one(original.id)
      expectStatus(marked, 200)
      expectRule(
        marked,
        recordOf(marked).amendedBy === copy.id &&
          denialsOf(recordOf(marked)).amend === RECORD_DENIAL_REASONS.amended,
        `amendedBy "${copy.id}" і deniedActions.amend = "amended"`,
      )
      expectError(await bench.act(recordOf(marked), "amend"), "forbidden")
      if (permanent) return
      expectStatus(await bench.remove(copy.id), 204)
      const again = await bench.act(await bench.read(original.id), "amend")
      expectStatus(again, 201)
    },
  },
  {
    id: "documents.reverse",
    title:
      "сторно — новий проведений документ із сумою з мінусом; вдруге не сторнують і не скасовують",
    norm: "ADR-0057",
    missing: withoutActions("reverse"),
    async run(bench) {
      const { totalField, transitions } = documentOf(bench)
      const original = await readyFor(bench, "reverse")
      const reply = await actWithReason(bench, original, "reverse")
      expectStatus(reply, 201)
      const reversal = recordOf(reply)
      expectRule(
        reply,
        reversal.id !== original.id &&
          reversal.docStatus === "submitted" &&
          hasNumber(reversal) &&
          reversal.number !== original.number &&
          reversal.reversalOf === original.id,
        `новий проведений документ зі своїм номером і reversalOf "${original.id}"`,
      )
      expectRule(
        reply,
        reversal[totalField] === -Number(original[totalField]),
        `${totalField} = ${String(-Number(original[totalField]))}`,
      )
      // Пояс компанії засів не задає: сторно датовано сьогодні, з точністю до доби.
      const today = todayIn("UTC")
      expectRule(
        reply,
        [addDays(today, -1), today, addDays(today, 1)].includes(
          String(reversal.date),
        ),
        `дату сторно — сьогодні, ${today}`,
      )
      const marked = await bench.one(original.id)
      expectStatus(marked, 200)
      const seen = recordOf(marked)
      const denials = denialsOf(seen)
      const to = transitions.find(({ id }) => id === "reverse")?.to
      const closed = ["reverse", "cancel"].filter((action) =>
        hasAction(bench.probe, action),
      )
      expectRule(
        marked,
        seen.docStatus === "submitted" &&
          seen.status === to &&
          seen.reversedBy === reversal.id &&
          closed.every(
            (action) => denials[action] === RECORD_DENIAL_REASONS.reversed,
          ),
        `статус "${String(to)}", reversedBy "${reversal.id}" і заборони з кодом "reversed"`,
      )
      for (const action of closed)
        expectError(await actWithReason(bench, seen, action), "forbidden")
    },
  },
] as const satisfies readonly ResourceScenario[]
