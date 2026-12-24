/**
 * Службові адреси (компанія, ролі, журнал, кабінет): форма відповіді. Без параметрів у шляху й лише `GET`:
 * сценарій нічого не змінює, а схему бере з переліку адрес (ADR-0109).
 */
import type { Endpoint } from "@/lib/endpoints"
import { NUMBERING_ENDPOINTS } from "@/lib/numbering"
import { SAVED_VIEW_ENDPOINTS } from "@/lib/saved-views"
import { TRASH_ENDPOINTS } from "@/lib/trash"

import {
  ConformanceFailure,
  ConformanceSkip,
  replyText,
} from "./conformance-http"
import { query, type Scenario } from "./conformance-scenario"
import { projectEndpoints } from "./conformance-session"

/** Лічильники питають за серією (ADR-0058), а серій у засіві немає: їх перевірить група документів. */
const NEEDS_RECORD: ReadonlySet<Endpoint> = new Set<Endpoint>([
  NUMBERING_ENDPOINTS.counters,
])
/** Адреси, які клієнт кіта завжди питає з ресурсом (ADR-0017, ADR-0095). */
const NEEDS_RESOURCE: ReadonlySet<Endpoint> = new Set<Endpoint>([
  SAVED_VIEW_ENDPOINTS.list,
  TRASH_ENDPOINTS.list,
])

export const PLATFORM_SCENARIOS = [
  {
    id: "platform.shapes",
    title: "службові адреси віддають дані за схемами довідника",
    norm: "ADR-0109",
    async run(session) {
      const { client, companyId } = await session.as("owner")
      const resource = session.driver.resources[0]?.resource
      const problems: string[] = []
      const isReachable = (endpoint: Endpoint) =>
        !NEEDS_RECORD.has(endpoint) &&
        (resource !== undefined || !NEEDS_RESOURCE.has(endpoint))
      const endpoints = projectEndpoints(
        session.driver,
        (endpoint) =>
          endpoint.method === "GET" &&
          !endpoint.access &&
          !endpoint.path.includes(":") &&
          typeof endpoint.response === "object" &&
          isReachable(endpoint),
      )
      if (!endpoints.length)
        throw new ConformanceSkip("службових адрес у проекті немає")
      for (const endpoint of endpoints) {
        try {
          const reply = await client.send(endpoint, {
            companyId: companyId("north"),
            ...(resource && NEEDS_RESOURCE.has(endpoint)
              ? { query: query({ resource }) }
              : {}),
          })
          if (reply.status !== 200)
            problems.push(
              `${reply.address} → ${replyText(reply)}: очікували 200; якщо адреси в проекті немає, додайте "GET ${endpoint.path}" у \`without\``,
            )
        } catch (error) {
          if (!(error instanceof ConformanceFailure)) throw error
          problems.push(error.message)
        }
      }
      if (problems.length) throw new ConformanceFailure(problems.join("\n"))
    },
  },
] as const satisfies readonly Scenario[]
