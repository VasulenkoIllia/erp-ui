/**
 * Документ на підставі іншого (ADR-0067, ADR-0072): замовлення з пропозиції, рахунок із замовлення, кредит-нота з
 * рахунку. Дію називає граф (`creates`), схему нового документа — опис ресурсу.
 */
import { RECORD_DENIAL_REASONS } from "@/lib/record-access"

import type { CreatedDocument, ResourceProbe } from "./conformance-driver"
import { denialsOf, documentOf, linesOf, readyFor } from "./conformance-graph"
import {
  expectError,
  expectRule,
  expectStatus,
  isKept,
  recordOf,
  type AnyRecord,
  type Reply,
} from "./conformance-http"
import type {
  ResourceBench,
  ResourceScenario,
  Where,
} from "./conformance-scenario"
import { ROLE_ADDRESSES, withColleague } from "./conformance-team"

const colleague = { person: "colleague" } as const

interface CreatingAction {
  readonly action: string
  /** Новий документ: опис і ресурс, який назвав граф. */
  readonly created: CreatedDocument & { readonly resource: string }
}

/** Дії графа, що створюють документ іншого ресурсу, з описом нового. */
export function creatingActions({ document }: ResourceProbe): CreatingAction[] {
  return (document?.transitions ?? []).flatMap(({ id, creates }) => {
    const created = document?.creates?.[id]
    return creates && created
      ? [{ action: id, created: { ...created, resource: creates } }]
      : []
  })
}

/** Дія графа створює документ, а в описі її забуто: без рядка в підсумку прогалини не видно. */
function noteUndescribed({ session, probe }: ResourceBench): void {
  const { transitions, creates } = documentOf({ probe })
  for (const action of transitions)
    if (action.creates && !creates?.[action.id])
      session.notes.add(
        `${probe.resource}: дія ${action.id} створює ${action.creates}, а в описі \`document.creates\` її немає — не перевірено.`,
      )
}

const withoutCreates = (probe: ResourceProbe) =>
  creatingActions(probe).length
    ? undefined
    : "дії документа не створюють документів іншого ресурсу (`creates`)"

/** Документ на підставі цього: відповідь дії — запис іншого ресурсу, тож і схема його. */
export const createFrom = (
  bench: ResourceBench,
  record: AnyRecord,
  action: string,
  { schema }: CreatedDocument,
  where?: Where,
): Promise<Reply> => bench.act(record, action, {}, { ...where, record: schema })

export const CREATE_SCENARIOS = [
  {
    id: "documents.creates",
    title:
      "документ на підставі — чернетка з тим самим клієнтом і рядками; де він один, другий — 403 `linked`",
    norm: "ADR-0067",
    missing: withoutCreates,
    async run(bench) {
      const { textField } = bench.probe
      const { totalField } = documentOf(bench)
      noteUndescribed(bench)
      for (const { action, created } of creatingActions(bench.probe)) {
        const source = await readyFor(bench, action)
        const reply = await createFrom(bench, source, action, created)
        expectStatus(reply, 201)
        const draft = recordOf(reply)
        expectRule(
          reply,
          draft.docStatus === "draft" && draft.number === null,
          'чернетку: docStatus "draft", number null',
        )
        expectRule(
          reply,
          draft[textField] === source[textField] &&
            draft[totalField] === source[totalField],
          `ті самі ${textField} і ${totalField}, що в документі-підставі`,
        )
        if (!created.isOnce) continue
        expectRule(
          reply,
          isKept(linesOf(source), linesOf(draft)),
          "ті самі рядки, що в документі-підставі",
        )
        const marked = await bench.one(source.id)
        expectStatus(marked, 200)
        const latest = recordOf(marked)
        expectRule(
          marked,
          denialsOf(latest)[action] === RECORD_DENIAL_REASONS.linked,
          `deniedActions.${action} = "linked"`,
        )
        expectError(
          await createFrom(bench, latest, action, created),
          "forbidden",
        )
      }
    },
  },
  {
    id: "documents.creates-right",
    title:
      "документ на підставі потребує права створювати й новий документ, а не лише права на дію",
    norm: "ADR-0067",
    needs: ROLE_ADDRESSES,
    missing: withoutCreates,
    async run(bench) {
      const { resource } = bench.probe
      for (const { action, created } of creatingActions(bench.probe)) {
        const source = await readyFor(bench, action)
        const rights = [`${resource}:read`, `${resource}:${action}`]
        const attempt = () =>
          createFrom(bench, source, action, created, colleague)
        await withColleague(bench.session, rights, async () => {
          expectError(await attempt(), "forbidden")
        })
        // З ним та сама людина створює: інакше 403 міг би бути від чогось іншого.
        await withColleague(
          bench.session,
          [...rights, `${created.resource}:create`],
          async () => {
            expectStatus(await attempt(), 201)
          },
        )
      }
    },
  },
] as const satisfies readonly ResourceScenario[]
