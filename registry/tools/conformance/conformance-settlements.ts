/**
 * Оплати (ADR-0073, ADR-0111): не більші за борг рахунку, подвійне натискання не створює другої, рахунок і ключ
 * повтору — своєї компанії. Оплату описує модуль K4 (`document.pays`); кредит-ноти — `conformance-credits`.
 */
import {
  issuedCredit,
  missingCredit,
  PART_QUANTITY,
} from "./conformance-credits"
import {
  actWithReason,
  denialsOf,
  documentOf,
  hasAction,
  withoutTrait,
} from "./conformance-graph"
import {
  ConformanceFailure,
  expectError,
  expectFieldError,
  expectRule,
  expectSaved,
  expectStatus,
  listOf,
  recordOf,
} from "./conformance-http"
import {
  query,
  type ResourceBench,
  type ResourceScenario,
} from "./conformance-scenario"

const CONCURRENT_PAYMENTS = 5

interface Allocation {
  readonly invoiceId: string
  readonly amount: number
}
type PaymentBody = Readonly<Record<string, unknown>>

/** Тіло повної оплати нового рахунку: його рознесення й готує опис. */
async function fullPayment(bench: ResourceBench, company?: "south") {
  const { requestField } = bench.probe
  const body: PaymentBody = await bench.body(bench.mark(), {}, company)
  const { allocations = [] } = body as { allocations?: readonly Allocation[] }
  const [allocation] = allocations
  const { pays } = documentOf(bench)
  if (!allocation || !pays)
    throw new ConformanceFailure(
      `${bench.probe.resource}: \`prepare\` без \`allocations\``,
    )
  /** Те саме тіло зі змінами; ключ повтору — новий, бо це інша оплата. */
  const changed = (changes: PaymentBody): PaymentBody => ({
    ...body,
    ...(requestField ? { [requestField]: crypto.randomUUID() } : {}),
    ...changes,
  })
  return {
    body,
    allocation,
    invoices: bench.session.resource(pays),
    changed,
    paying: (amount: number): PaymentBody =>
      changed({ amount, allocations: [{ ...allocation, amount }] }),
  }
}

const missingPays = withoutTrait("pays")

export const SETTLEMENT_SCENARIOS = [
  {
    id: "payments.debt",
    title:
      "оплата не більша за борг рахунку й дорівнює рознесенню; рахунок — того самого клієнта",
    norm: "ADR-0073",
    missing: missingPays,
    async run(bench) {
      const { allocation, invoices, paying, changed } = await fullPayment(bench)
      const { amount, invoiceId } = allocation
      const other = await fullPayment(bench)
      const draft = await invoices.created(invoices.mark())
      for (const [wrong, field, code] of [
        [paying(amount + 1), "allocations.0.amount", "exceeds_debt"],
        [changed({ amount: amount - 1 }), "amount", "not_allocated"],
        [
          changed({
            allocations: [
              { invoiceId, amount: amount - 1 },
              { invoiceId, amount: 1 },
            ],
          }),
          "allocations.1.invoiceId",
          "duplicate",
        ],
        [
          changed({ allocations: [other.allocation] }),
          "allocations.0.invoiceId",
          "invoice_unavailable",
        ],
        // Чернетку рахунку клієнтові ще не виставили: платити нема за що.
        [
          changed({
            clientId: draft.clientId,
            allocations: [{ invoiceId: draft.id, amount }],
          }),
          "allocations.0.invoiceId",
          "invoice_unavailable",
        ],
      ] as const)
        expectFieldError(await bench.create(wrong), field, code)
      const invoice = await invoices.one(invoiceId)
      expectStatus(invoice, 200)
      expectRule(
        invoice,
        !recordOf(invoice).paidTotal,
        "рахунок без оплат: жодної з хибних не прийнято",
      )
    },
  },
  {
    id: "payments.status",
    title:
      "часткова оплата лишає рахунок виставленим, повна — «Оплачено»; скасована повертає борг",
    norm: "ADR-0073",
    missing: missingPays,
    async run(bench) {
      const { allocation, invoices, paying } = await fullPayment(bench)
      const { amount, invoiceId } = allocation
      const { status: issued } = await invoices.read(invoiceId)
      const expectPaid = async (status: unknown, paidTotal: number) => {
        const reply = await invoices.one(invoiceId)
        expectStatus(reply, 200)
        const record = recordOf(reply)
        expectRule(
          reply,
          record.status === status && record.paidTotal === paidTotal,
          `статус "${String(status)}" і paidTotal ${String(paidTotal)}`,
        )
        return { reply, record }
      }
      expectStatus(await bench.create(paying(1)), 201)
      await expectPaid(issued, 1)
      const rest = await bench.create(paying(amount - 1))
      expectStatus(rest, 201)
      const { reply, record } = await expectPaid("paid", amount)
      if (hasAction(invoices.probe, "cancel")) {
        expectRule(
          reply,
          denialsOf(record).cancel === "has_payments",
          'deniedActions.cancel = "has_payments"',
        )
        expectError(
          await actWithReason(invoices, record, "cancel"),
          "forbidden",
        )
      }
      if (!hasAction(bench.probe, "cancel")) return
      expectSaved(await actWithReason(bench, recordOf(rest), "cancel"))
      await expectPaid(issued, 1)
    },
  },
  {
    id: "payments.repeat",
    title:
      "повтор із тим самим `requestId` — та сама оплата, друга не створюється; з іншим тілом — 409",
    norm: "ADR-0111",
    missing: (probe) =>
      probe.requestField
        ? missingPays(probe)
        : "опис ресурсу не має `requestField`",
    async run(bench) {
      const { requestField = "" } = bench.probe
      const { body, allocation, paying } = await fullPayment(bench)
      const replies = await Promise.all(
        Array.from({ length: CONCURRENT_PAYMENTS }, () => bench.create(body)),
      )
      replies.push(await bench.create(body))
      const ids = new Set<string>()
      for (const reply of replies) {
        expectSaved(reply)
        ids.add(recordOf(reply).id)
        expectRule(reply, ids.size === 1, "ту саму оплату з тим самим `id`")
      }
      const other = {
        ...paying(allocation.amount - 1),
        [requestField]: body[requestField],
      }
      expectError(await bench.create(other), "request_id_reused")
      const list = await bench.list(query({ clientId: String(body.clientId) }))
      expectStatus(list, 200)
      expectRule(list, listOf(list).total === 1, "одну оплату клієнта")
    },
  },
  {
    id: "payments.concurrent",
    title: "одночасні різні оплати разом не перевищують боргу",
    norm: "ADR-0073",
    missing: missingPays,
    async run(bench) {
      const { allocation, invoices, paying } = await fullPayment(bench)
      const { amount, invoiceId } = allocation
      const bodies = Array.from({ length: CONCURRENT_PAYMENTS }, () =>
        paying(amount),
      )
      const replies = await Promise.all(
        bodies.map((body) => bench.create(body)),
      )
      const [paid, ...refused] = replies.sort((a, b) => a.status - b.status)
      if (!paid) return
      expectStatus(paid, 201)
      for (const reply of refused)
        expectRule(
          reply,
          reply.status === 422 || reply.status === 409,
          "відмову: борг уже сплачено",
        )
      const invoice = await invoices.one(invoiceId)
      expectStatus(invoice, 200)
      expectRule(
        invoice,
        recordOf(invoice).paidTotal === amount,
        `paidTotal ${String(amount)}`,
      )
    },
  },
  {
    id: "payments.credited",
    title:
      "борг рахунку — без повернутого кредит-нотами: оплата на всю суму — 422",
    norm: "ADR-0072",
    missing: (probe) => {
      const { pays } = probe.document ?? {}
      return missingPays(probe) ?? (pays ? missingCredit(pays) : undefined)
    },
    async run(bench) {
      const { allocation, invoices, paying } = await fullPayment(bench)
      const { amount, invoiceId } = allocation
      const note = await issuedCredit(invoices, invoiceId, PART_QUANTITY)
      const debt = amount - Number(note[documentOf(invoices).totalField])
      expectFieldError(
        await bench.create(paying(debt + 1)),
        "allocations.0.amount",
        "exceeds_debt",
      )
      expectStatus(await bench.create(paying(debt)), 201)
      const invoice = await invoices.one(invoiceId)
      expectStatus(invoice, 200)
      expectRule(
        invoice,
        recordOf(invoice).status === "paid" &&
          recordOf(invoice).paidTotal === debt,
        `статус "paid" і paidTotal ${String(debt)}: решту повернула кредит-нота`,
      )
    },
  },
  {
    id: "payments.company",
    title:
      "оплата не гасить рахунку іншої компанії, а ключ повтору діє в межах своєї",
    norm: "RIGHTS-2.4",
    missing: missingPays,
    async run(bench) {
      const south = await fullPayment(bench, "south")
      const { body, changed } = await fullPayment(bench)
      // Клієнт — свій: чужого сервер відхилив би раніше, ніж дійшов до рахунку.
      const { amount } = south.allocation
      expectFieldError(
        await bench.create(
          changed({ amount, allocations: [south.allocation] }),
        ),
        "allocations.0.invoiceId",
        "invoice_unavailable",
      )
      const { requestField } = bench.probe
      if (!requestField) return
      const paid = await bench.create(body)
      expectStatus(paid, 201)
      const same = { ...south.body, [requestField]: body[requestField] }
      const other = await bench.create(same, { company: "south" })
      expectStatus(other, 201)
      expectRule(
        other,
        recordOf(other).id !== recordOf(paid).id,
        "нову оплату своєї компанії, а не оплату іншої з тим самим ключем",
      )
    },
  },
] as const satisfies readonly ResourceScenario[]
