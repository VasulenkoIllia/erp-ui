/**
 * Суми документа (ADR-0056, ADR-0059): рахує сервер — за рядком, зі знижками, податком і округленням кіта; суми з
 * тіла запиту не беруться. Приклади — `conformance-lines`, правило — `lib/document-sums`.
 */
import { savedDocumentLineSchema } from "@/lib/document-lines"
import { documentSumsOf } from "@/lib/document-sums"

import { documentOf, withoutTrait } from "./conformance-graph"
import {
  expectFieldError,
  expectRule,
  expectStatus,
  isKept,
  recordOf,
  type AnyRecord,
  type Reply,
} from "./conformance-http"
import {
  DOCUMENT_BODY,
  itemLine,
  TOTALS_EXAMPLES,
  VAT_ON_TOP,
  type DocumentLinesBody,
} from "./conformance-lines"
import type { ResourceBench, ResourceScenario } from "./conformance-scenario"

const missing = withoutTrait("hasLines")
/** Суми, яких сервер не порахував би: із тіла вони потрапити в документ не мають. */
const FORGED_SUM = 7_777_777
const FORGED_TOTALS = {
  amount: FORGED_SUM,
  discount: 0,
  documentDiscount: 0,
  net: FORGED_SUM,
  tax: 0,
  total: FORGED_SUM,
}

/** Хибні рядки й знижки: шлях поля в `fieldErrors` і код. */
const REFUSED_LINES: readonly (readonly [
  body: Partial<DocumentLinesBody>,
  field: string,
  code: string,
])[] = [
  [
    { lines: [itemLine("a", "1", { quantity: "0" })] },
    "lines.0.quantity",
    "positive",
  ],
  [
    { lines: [itemLine("a", "1", { quantity: "-1" })] },
    "lines.0.quantity",
    "invalid",
  ],
  [
    { lines: [itemLine("a", "1", { quantity: "1.0001" })] },
    "lines.0.quantity",
    "invalid",
  ],
  [{ lines: [itemLine("a", "1,5")] }, "lines.0.price", "invalid"],
  // Другий рядок хибний, перший — ні: індекс у шляху той, що в тілі.
  [
    { lines: [itemLine("a", "1"), itemLine("b", "1", { name: " " })] },
    "lines.1.name",
    "required",
  ],
  [
    {
      lines: [
        itemLine("a", "10", { discountPercent: 10, discountAmount: 100 }),
      ],
    },
    "lines.0.discountAmount",
    "discount_both",
  ],
  [
    { lines: [itemLine("a", "10", { discountAmount: 1_001 })] },
    "lines.0.discountAmount",
    "discount_exceeds",
  ],
  [
    { lines: [itemLine("a", "10")], discountAmount: 1_001 },
    "discountAmount",
    "discount_exceeds",
  ],
]

/** Суми рядків товару, документа й шапки — ті самі, що рахує кіт. */
function expectSums(
  bench: ResourceBench,
  reply: Reply,
  body: DocumentLinesBody,
  title: string,
): void {
  const { totalField } = documentOf(bench)
  const record: AnyRecord = recordOf(reply)
  const sums = documentSumsOf({ currency: String(record.currency), ...body })
  if (!sums) throw new Error(`conformance: приклад «${title}» без сум`)
  const saved = Array.isArray(record.lines) ? (record.lines as unknown[]) : []
  sums.lines.forEach((line, index) => {
    if (line.kind !== "item") return
    const { data } = savedDocumentLineSchema.safeParse(saved[index])
    expectRule(
      reply,
      isKept(line.totals, data?.totals),
      `${title}: суми рядка ${String(index)} ${JSON.stringify(line.totals)}`,
    )
  })
  expectRule(
    reply,
    isKept(sums.totals, record.totals) && record[totalField] === sums.total,
    `${title}: ${totalField} ${String(sums.total)} і totals ${JSON.stringify(sums.totals)}`,
  )
}

export const TOTAL_SCENARIOS = [
  {
    id: "totals.lines",
    title:
      "суми рядків і документа — за правилом кіта: округлення, знижки, податок",
    norm: "ADR-0056",
    missing,
    async run(bench) {
      for (const { title, ...body } of TOTALS_EXAMPLES) {
        const reply = await bench.create(await bench.body(bench.mark(), body))
        expectStatus(reply, 201)
        expectSums(bench, reply, body, title)
        const saved = await bench.one(recordOf(reply).id)
        expectStatus(saved, 200)
        expectSums(bench, saved, body, title)
      }
    },
  },
  {
    id: "totals.server",
    title: "суми з тіла запиту сервер не бере, а рахує сам",
    norm: "ADR-0056",
    missing,
    async run(bench) {
      const { totalField } = documentOf(bench)
      const body = { ...DOCUMENT_BODY, lines: [itemLine("a", "12.34")] }
      const forged = {
        [totalField]: FORGED_SUM,
        totals: { ...FORGED_TOTALS, taxes: [] },
        lines: body.lines.map((line) => ({ ...line, totals: FORGED_TOTALS })),
      }
      const reply = await bench.create(
        await bench.body(bench.mark(), { ...body, ...forged }),
      )
      // Відхилити зайві поля цілком сервер теж може (ADR-0112).
      if (reply.status !== 422) {
        expectStatus(reply, 201)
        expectSums(bench, reply, body, "сума з тіла")
      }
      const record =
        reply.status === 422
          ? await bench.created(bench.mark(), body)
          : recordOf(reply)
      await bench.changedDespite(record, forged)
      const saved = await bench.one(record.id)
      expectStatus(saved, 200)
      expectSums(bench, saved, body, "сума з тіла зміни")
    },
  },
  {
    id: "totals.change",
    title: "зміна рядків чи знижки перераховує суми, зміна назви — ні",
    norm: "ADR-0056",
    missing,
    async run(bench) {
      const lines = [
        itemLine("a", "19.99", { quantity: "3", tax: VAT_ON_TOP }),
        itemLine("b", "5.55"),
      ]
      const created = await bench.created(bench.mark())
      const steps: readonly (readonly [
        title: string,
        change: Partial<DocumentLinesBody>,
      ])[] = [
        ["нові рядки", { lines }],
        ["знижка документа", { discountPercent: 12.5 }],
        ["один рядок замість двох", { lines: lines.slice(0, 1) }],
      ]
      let body: DocumentLinesBody = DOCUMENT_BODY
      let { version } = created
      for (const [title, change] of steps) {
        const reply = await bench.update(created.id, { ...change, version })
        expectStatus(reply, 200)
        ;({ version } = recordOf(reply))
        body = { ...body, ...change }
        expectSums(bench, reply, body, title)
      }
      const renamed = await bench.update(created.id, {
        ...(await bench.change(bench.mark())),
        version,
      })
      expectStatus(renamed, 200)
      expectSums(bench, renamed, body, "після зміни назви")
    },
  },
  {
    id: "totals.refused",
    title:
      "хибний рядок чи знижка в новому документі й у зміні — 422 зі шляхом `lines.<індекс>.<поле>`",
    norm: "ADR-0056",
    missing,
    async run(bench) {
      const { id, version } = await bench.created(bench.mark())
      for (const [body, field, code] of REFUSED_LINES) {
        expectFieldError(
          await bench.create(await bench.body(bench.mark(), body)),
          field,
          code,
        )
        expectFieldError(
          await bench.update(id, { ...body, version }),
          field,
          code,
        )
      }
    },
  },
] as const satisfies readonly ResourceScenario[]
