/**
 * Кредит-ноти рахунку (ADR-0072): разом не більші за рахунок — за кількістю в кожному рядку й за сумою, хоч би скільки
 * чернеток чекало. Створює їх дія `creditNote` рахунку K2.
 */
import { createFrom } from "./conformance-creates"
import type { ResourceProbe } from "./conformance-driver"
import {
  actWithReason,
  denialsOf,
  documentOf,
  hasAction,
  submitted,
} from "./conformance-graph"
import {
  ConformanceFailure,
  expectError,
  expectFieldError,
  expectRule,
  expectSaved,
  expectStatus,
  recordOf,
  type AnyRecord,
  type Reply,
} from "./conformance-http"
import type { ResourceBench, ResourceScenario } from "./conformance-scenario"

/** Дія рахунку, що створює кредит-ноту. */
const CREDIT_NOTE = "creditNote"
/** Частина кожного рядка типового документа (`DOCUMENT_BODY`): решта лишається неповернутою. */
export const PART_QUANTITY = "1"
const TOO_MANY = "1000"

export const missingCredit = (probe: ResourceProbe) =>
  hasAction(probe, CREDIT_NOTE) && probe.document?.creates?.[CREDIT_NOTE]
    ? undefined
    : `дії \`${CREDIT_NOTE}\` в описі документа немає`

/** Кредит-ноти рахунку — ресурс, який назвав граф, і схема, яку дав опис. */
function creditNotesOf(bench: ResourceBench): ResourceBench {
  const { transitions, creates } = documentOf(bench)
  const resource = transitions.find(({ id }) => id === CREDIT_NOTE)?.creates
  const schema = creates?.[CREDIT_NOTE]?.schema
  if (!resource || !schema)
    throw new ConformanceFailure(`${bench.probe.resource}: немає кредит-нот`)
  // Списку кредит-нот сценарії не читають: досить схеми картки.
  return bench.session.resource({
    resource,
    schema,
    textField: bench.probe.textField,
    create: () => ({}),
  })
}

/** Зміна кількості в усіх рядках кредит-ноти: рядок тіла — `id` рядка рахунку й кількість. */
const changeQuantity = (
  notes: ResourceBench,
  { id, version, lines }: AnyRecord,
  quantity: string,
): Promise<Reply> =>
  notes.update(id, {
    lines: (lines as { id: string }[]).map((line) => ({
      id: line.id,
      quantity,
    })),
    version,
  })

/** Чернетка кредит-ноти на все, чого ще не повернули; рахунок — свіжий: дія над ним могла підняти версію. */
async function creditDraft(
  invoices: ResourceBench,
  invoiceId: string,
): Promise<AnyRecord> {
  const { schema } = creditNotesOf(invoices).probe
  const reply = await createFrom(
    invoices,
    await invoices.read(invoiceId),
    CREDIT_NOTE,
    { schema },
  )
  expectStatus(reply, 201)
  return recordOf(reply)
}

/** Виставлена кредит-нота на `quantity` кожного рядка рахунку. */
export async function issuedCredit(
  invoices: ResourceBench,
  invoiceId: string,
  quantity: string,
): Promise<AnyRecord> {
  const notes = creditNotesOf(invoices)
  const draft = await creditDraft(invoices, invoiceId)
  const changed = await changeQuantity(notes, draft, quantity)
  expectStatus(changed, 200)
  return notes.ran(recordOf(changed), "submit")
}

const isRefused = ({ status }: Reply) =>
  status === 403 || status === 409 || status === 422

/** Рахунок, повернутий повністю: нової кредит-ноти не дають, скасувати не можна. */
async function expectCovered(
  bench: ResourceBench,
  invoice: AnyRecord,
): Promise<void> {
  const total = invoice[documentOf(bench).totalField]
  const reply = await bench.one(invoice.id)
  expectStatus(reply, 200)
  const covered = recordOf(reply)
  const denials = denialsOf(covered)
  const canCancel = hasAction(bench.probe, "cancel")
  expectRule(
    reply,
    covered.creditedTotal === total &&
      denials[CREDIT_NOTE] === "credited" &&
      (!canCancel || denials.cancel === "linked"),
    `creditedTotal ${String(total)}, deniedActions: ${CREDIT_NOTE} "credited", cancel "linked"`,
  )
  expectError(await bench.act(covered, CREDIT_NOTE), "forbidden")
  if (canCancel)
    expectError(await actWithReason(bench, covered, "cancel"), "forbidden")
}

export const CREDIT_SCENARIOS = [
  {
    id: "credits.limit",
    title:
      "кредит-ноти разом не більші за рахунок: повернуте частинами — рівно його сума, далі нової не дають",
    norm: "ADR-0072",
    missing: missingCredit,
    async run(bench) {
      const { totalField } = documentOf(bench)
      const notes = creditNotesOf(bench)
      const invoice = await submitted(bench)
      // Чернетка кількості не резервує: ця — на весь рахунок, а частину тим часом поверне інша.
      const whole = await creditDraft(bench, invoice.id)
      expectFieldError(
        await changeQuantity(notes, whole, TOO_MANY),
        "lines.0.quantity",
        "exceeds_invoice",
      )
      const part = await issuedCredit(bench, invoice.id, PART_QUANTITY)
      const extra = await notes.act(whole, "submit")
      expectRule(
        extra,
        isRefused(extra),
        "відмову: частину рядків уже повернула інша кредит-нота",
      )
      const rest = await notes.act(
        await creditDraft(bench, invoice.id),
        "submit",
      )
      expectSaved(rest)
      const total = Number(invoice[totalField])
      expectRule(
        rest,
        Number(recordOf(rest)[totalField]) === total - Number(part[totalField]),
        `${totalField} решти ${String(total - Number(part[totalField]))}: разом — рівно сума рахунку`,
      )
      await expectCovered(bench, invoice)
    },
  },
  {
    id: "credits.concurrent",
    title: "дві повні кредит-ноти, виставлені разом: проходить одна",
    norm: "ADR-0111",
    missing: missingCredit,
    async run(bench) {
      const notes = creditNotesOf(bench)
      const invoice = await submitted(bench)
      const drafts = [
        await creditDraft(bench, invoice.id),
        await creditDraft(bench, invoice.id),
      ]
      const replies = await Promise.all(
        drafts.map((draft) => notes.act(draft, "submit")),
      )
      const [issued, second] = replies.sort((a, b) => a.status - b.status)
      if (!issued || !second) return
      expectSaved(issued)
      expectRule(
        second,
        isRefused(second),
        "відмову: рахунок уже повернула перша кредит-нота",
      )
      await expectCovered(bench, invoice)
    },
  },
] as const satisfies readonly ResourceScenario[]
