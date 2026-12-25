/**
 * Журнал аудиту в межах компанії (ADR-0013, ADR-0036): подія однієї компанії для іншої не існує — ні в історії
 * запису, ні в стрічці, ні у вивантаженні, хоч би та сама людина керувала обома.
 */
import { AUDIT_ENDPOINTS, type AuditPage } from "@/lib/audit"

import {
  ConformanceFailure,
  expectError,
  expectRule,
  expectStatus,
} from "./conformance-http"
import { query, type ResourceScenario } from "./conformance-scenario"
import { askTeam, type TeamCall } from "./conformance-team"

const south = { company: "south" } as const
const viewer = { person: "viewer" } as const
/** Подія, щойно записана, — на першій сторінці стрічки, від новіших до старіших. */
const FEED_PAGE = 100
const CSV_CELL_END = /["\s,;]+/

export const AUDIT_SCENARIOS = [
  {
    id: "audit.company",
    title:
      "зміна запису — в журналі його компанії; іншій компанії й без права її не видно ні за записом, ні в стрічці",
    norm: "RIGHTS-12.1",
    needs: [AUDIT_ENDPOINTS.events],
    async run(bench) {
      const { session, probe } = bench
      const { id } = await bench.created(bench.mark())
      const eventsFor = async (search: string, call?: TeamCall) => {
        const reply = await askTeam(session, AUDIT_ENDPOINTS.events, {
          ...call,
          query: search,
        })
        expectStatus(reply, 200)
        return { reply, page: reply.body as AuditPage }
      }
      const history = query({ targetType: probe.resource, targetId: id })
      const feed = query({ perPage: FEED_PAGE })
      const own = await eventsFor(history)
      expectRule(
        own.reply,
        own.page.total > 0 &&
          own.page.data.every(({ target }) => target?.id === id),
        `події лише про запис ${id}`,
      )
      const other = await eventsFor(history, south)
      expectRule(other.reply, other.page.total === 0, "порожній журнал")
      // Без цілі у фільтрі: компанію сервер мусить додати сам.
      const inFeed = ({ page }: { page: AuditPage }) =>
        page.data.some(({ target }) => target?.id === id)
      const north = await eventsFor(feed)
      expectRule(north.reply, inFeed(north), `подію про ${id} у стрічці`)
      const foreign = await eventsFor(feed, south)
      expectRule(
        foreign.reply,
        !inFeed(foreign),
        `стрічку без події про ${id} іншої компанії`,
      )
      expectError(
        await askTeam(session, AUDIT_ENDPOINTS.events, {
          ...viewer,
          query: history,
        }),
        "forbidden",
      )
    },
  },
  {
    id: "audit.export",
    title: "вивантаження журналу — подій своєї компанії, а не іншої",
    norm: "RIGHTS-12.1",
    needs: [AUDIT_ENDPOINTS.export],
    async run(bench) {
      const { session, probe } = bench
      const { client, companyId } = await session.as("owner")
      const text = bench.mark()
      const { id } = await bench.created(text)
      const search = query({ targetType: probe.resource, targetId: id })
      // Файл, а не JSON: у таблиці подія видна за назвою запису чи клітинкою з його `id` (частиною дати він не рахується).
      const exported = async (company: "north" | "south") => {
        const reply = await client.raw(AUDIT_ENDPOINTS.export, {
          companyId: companyId(company),
          query: search,
        })
        expectStatus(reply, 200)
        const file = String(reply.body)
        return file.includes(text) || file.split(CSV_CELL_END).includes(id)
      }
      if (!(await exported("north")))
        throw new ConformanceFailure(
          `GET ${AUDIT_ENDPOINTS.export.path}: очікували подію про запис «${text}»`,
        )
      if (await exported("south"))
        throw new ConformanceFailure(
          `GET ${AUDIT_ENDPOINTS.export.path}: у вивантаженні іншої компанії подія про запис «${text}»`,
        )
    },
  },
] as const satisfies readonly ResourceScenario[]
