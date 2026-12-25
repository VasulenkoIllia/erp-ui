/**
 * Зв'язки документа (ADR-0036, ADR-0061): потік документів, причина дії в журналі, дати й посилання на запис чужої
 * компанії. Документ на підставі іншого — `conformance-creates`.
 */
import { FIELD_ERROR_CODES } from "@/lib/api-errors"
import { AUDIT_ENDPOINTS } from "@/lib/audit"
import {
  documentFlowSchema,
  type DocumentFlowLink,
  type DocumentFlowNode,
} from "@/lib/document-links"
import { RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"

import { createFrom, creatingActions } from "./conformance-creates"
import {
  documentOf,
  hasAction,
  readyFor,
  reasonOf,
  submitted,
  withoutActions,
} from "./conformance-graph"
import {
  ConformanceSkip,
  expectError,
  expectFieldError,
  expectRule,
  expectStatus,
  recordOf,
  type AnyRecord,
  type Reply,
} from "./conformance-http"
import {
  query,
  uniqueMark,
  type ResourceBench,
  type ResourceScenario,
  type Where,
} from "./conformance-scenario"
import { askTeam, ROLE_ADDRESSES, withColleague } from "./conformance-team"

const colleague = { person: "colleague" } as const

async function flowOf(
  bench: ResourceBench,
  id: string,
  where?: Where,
): Promise<{ reply: Reply; documents: readonly DocumentFlowNode[] }> {
  const reply = await bench.send(RESOURCE_ENDPOINTS.documentFlow, {
    ...where,
    id,
  })
  expectStatus(reply, 200)
  return { reply, documents: documentFlowSchema.parse(reply.body).documents }
}

const nodeOf = (
  documents: readonly DocumentFlowNode[],
  resource: string,
  id: string,
) => documents.find((node) => node.resource === resource && node.id === id)

const hasLink = (
  node: DocumentFlowNode | undefined,
  { kind, resource, id }: DocumentFlowLink,
) =>
  node?.links?.some(
    (link) =>
      link.kind === kind && link.resource === resource && link.id === id,
  ) ?? false

/** Поля документа, якого людина читати не може: решта — вже його дані (ADR-0061). */
const HIDDEN_NODE_FIELDS: ReadonlySet<string> = new Set([
  "resource",
  "id",
  "access",
  "number",
  "links",
])

interface NodeRef {
  readonly resource: string
  readonly id: string
}

/** Документ і пов'язаний із ним документ іншого ресурсу; `link` — зв'язок «на підставі», звідки й куди. */
interface Related {
  readonly record: AnyRecord
  readonly other?: NodeRef
  readonly link?: readonly [from: NodeRef, to: NodeRef]
}

/** Оплата зі своїм рахунком, документ зі створеним із нього; немає ні того, ні того — просто проведений. */
async function relatedDocuments(bench: ResourceBench): Promise<Related> {
  const { resource } = bench.probe
  const [creating] = creatingActions(bench.probe)
  if (creating) {
    const { action, created } = creating
    const record = await readyFor(bench, action)
    const reply = await createFrom(bench, record, action, created)
    expectStatus(reply, 201)
    const other = { resource: created.resource, id: recordOf(reply).id }
    return { record, other, link: [other, { resource, id: record.id }] }
  }
  const record = await submitted(bench)
  const { pays } = documentOf(bench)
  const { allocations } = record
  const [first] = Array.isArray(allocations)
    ? (allocations as { invoiceId?: unknown }[])
    : []
  if (!pays || typeof first?.invoiceId !== "string") return { record }
  const other = { resource: pays.resource, id: first.invoiceId }
  return { record, other, link: [{ resource, id: record.id }, other] }
}

/** Пов'язаний документ очима людини без права на нього: є, але без даних. */
async function expectHidden(
  bench: ResourceBench,
  { id }: AnyRecord,
  other: NodeRef,
): Promise<void> {
  const { reply, documents } = await flowOf(bench, id, colleague)
  const node = nodeOf(documents, other.resource, other.id)
  // Схема кіта зайві поля відкидає, тож дивимось на саму відповідь.
  const { documents: sent } = reply.body as {
    documents: Record<string, unknown>[]
  }
  const raw = sent.find(
    (item) => item.resource === other.resource && item.id === other.id,
  )
  const shown = Object.entries(raw ?? {}).filter(
    ([field, value]) => value != null && !HIDDEN_NODE_FIELDS.has(field),
  )
  expectRule(
    reply,
    node?.access === "forbidden" && !shown.length,
    `${other.resource}:${other.id} — access "forbidden" і лише номер зі зв'язками`,
  )
}

export const LINK_SCENARIOS = [
  {
    id: "documents.flow",
    title:
      "потік документів: зв'язки в межах компанії, документ без права — `forbidden` без жодних даних",
    norm: "ADR-0061",
    needs: [RESOURCE_ENDPOINTS.documentFlow, ...ROLE_ADDRESSES],
    async run(bench) {
      const { resource, permanent } = bench.probe
      const { record, other, link } = await relatedDocuments(bench)
      const { reply, documents } = await flowOf(bench, record.id)
      const own = nodeOf(documents, resource, record.id)
      expectRule(
        reply,
        own?.access === "granted" && own.number === record.number,
        `документ запиту з номером ${String(record.number)}`,
      )
      const flow = { id: record.id }
      expectError(
        await bench.send(RESOURCE_ENDPOINTS.documentFlow, {
          ...flow,
          company: "south",
        }),
        "not_found",
      )
      for (const where of [
        { person: "nobody" } as const,
        await bench.outsider(),
      ])
        expectError(
          await bench.send(RESOURCE_ENDPOINTS.documentFlow, {
            ...flow,
            ...where,
          }),
          "forbidden",
        )
      if (other && link) {
        const [from, to] = link
        expectRule(
          reply,
          hasLink(nodeOf(documents, from.resource, from.id), {
            kind: "basedOn",
            ...to,
          }),
          `зв'язок basedOn ${from.resource}:${from.id} із ${to.resource}:${to.id}`,
        )
        await withColleague(bench.session, [`${resource}:read`], () =>
          expectHidden(bench, record, other),
        )
      } else
        bench.session.notes.add(
          `${resource}: пов'язаного документа опис не дає (\`creates\`, \`pays\`) — приховування в потоці не перевірено.`,
        )
      if (permanent || !hasAction(bench.probe, "amend")) return
      const cancelled = await readyFor(bench, "amend")
      const copy = await bench.ran(cancelled, "amend")
      const amended = await flowOf(bench, copy.id)
      expectRule(
        amended.reply,
        hasLink(nodeOf(amended.documents, resource, copy.id), {
          kind: "amendedFrom",
          resource,
          id: cancelled.id,
        }) && nodeOf(amended.documents, resource, cancelled.id) !== undefined,
        `обидва документи й зв'язок amendedFrom із ${cancelled.id}`,
      )
    },
  },
  {
    id: "documents.history",
    title: "причина дії — в історії документа",
    norm: "ADR-0057",
    needs: [AUDIT_ENDPOINTS.events],
    missing: withoutActions("cancel"),
    async run(bench) {
      if (!reasonOf(bench, "cancel"))
        throw new ConformanceSkip("скасування в графі причини не питає")
      const { session } = bench
      const { resource } = bench.probe
      const record = await readyFor(bench, "cancel")
      const reason = uniqueMark()
      await bench.ran(record, "cancel", { reason })
      const reply = await askTeam(session, AUDIT_ENDPOINTS.events, {
        query: query({ targetType: resource, targetId: record.id }),
      })
      expectStatus(reply, 200)
      const { data } = reply.body as { data: { reason?: string }[] }
      expectRule(
        reply,
        data.some((event) => event.reason === reason),
        `подію документа ${record.id} з причиною «${reason}»`,
      )
    },
  },
  {
    id: "documents.dates",
    title:
      "дата документа — календарний день: із часом чи неіснуюча — 422, друга дата не раніша за першу",
    norm: "ADR-0112",
    async run(bench) {
      const { dueField } = documentOf(bench)
      const refused = [
        [{ date: "2025-03-10T00:00:00.000Z" }, "date", "invalid"],
        [{ date: "2025-02-30" }, "date", "invalid"],
        ...(dueField
          ? [
              [
                { date: "2025-03-10", [dueField]: "2025-03-09" },
                dueField,
                "before_date",
              ] as const,
            ]
          : []),
      ] as const
      // Зміна має ті самі правила, що й створення: перевірка лише в `POST` пропустила б хибну дату другим кроком.
      const saved = bench.probe.unchangeable
        ? undefined
        : await bench.created(bench.mark())
      for (const [dates, field, code] of refused) {
        expectFieldError(
          await bench.create(await bench.body(bench.mark(), dates)),
          field,
          code,
        )
        if (saved)
          expectFieldError(
            await bench.update(saved.id, { ...dates, version: saved.version }),
            field,
            code,
          )
      }
    },
  },
] as const satisfies readonly ResourceScenario[]

/** Для кожного ресурсу з `links`, а не лише для документів: угода, задача проекту. */
export const RESOURCE_LINK_SCENARIOS = [
  {
    id: "company.links",
    title:
      "поле з `id` чужого запису: посилання на запис іншої компанії — 422 `invalid`",
    norm: "RIGHTS-2.6",
    missing: ({ links }) => (links ? undefined : "опис ресурсу не має `links`"),
    async run(bench) {
      const { probe, session } = bench
      for (const [field, target] of Object.entries(probe.links ?? {})) {
        const other = session.resource(target)
        const inSouth = { company: "south" } as const
        const { id } = await other.created(other.mark(), {}, inSouth)
        expectFieldError(
          await bench.create(await bench.body(bench.mark(), { [field]: id })),
          field,
          FIELD_ERROR_CODES.invalid,
        )
        if (probe.unchangeable) continue
        const record = await bench.created(bench.mark())
        expectFieldError(
          await bench.update(record.id, {
            [field]: id,
            version: record.version,
          }),
          field,
          FIELD_ERROR_CODES.invalid,
        )
        const saved = await bench.one(record.id)
        expectStatus(saved, 200)
        expectRule(
          saved,
          recordOf(saved)[field] === record[field],
          `${field} без змін після відмови`,
        )
      }
    },
  },
] as const satisfies readonly ResourceScenario[]
