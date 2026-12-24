/**
 * Прогноз воронки в моках (ADR-0117): `GET /deals/forecast` з фільтрами списку — угоди, які людина бачить, за
 * правилами `forecast-rules.ts` на день компанії. Частина `mocks.ts`.
 */
import type { HttpHandler } from "msw/http"

import { fromSearchParams } from "@/lib/api"
import type { CalendarDate } from "@/lib/dates"
import { mockRequestPermissions } from "@/lib/mock-company-roles"
import { mockEndpoint } from "@/lib/mock-endpoint"
import { invalidListParams } from "@/lib/mock-records"
import { scenarioFor } from "@/lib/mock-scenarios"
import { mockGrantsRecords } from "@/lib/mock-scope"
import {
  applyScenario,
  currentMockUser,
  json,
  unauthenticated,
} from "@/lib/mock-server"
import type { MockResourceDb } from "@/lib/mocks"

import { DEAL_ENDPOINTS, DEALS, type Deal } from "./contract"
import { forecastRows } from "./forecast-rules"
import { forbidden } from "./mock-deal-rules"

export function createForecastHandler({
  baseUrl = "/api/v1",
  db,
  fields,
  probabilities,
  today,
}: {
  readonly baseUrl?: string | undefined
  readonly db: MockResourceDb<Deal>
  /** Поля угоди: фільтр за іншим — 422, як у списку (ADR-0111). */
  readonly fields: ReadonlySet<string> | null
  readonly probabilities: Readonly<Record<string, number>>
  /** «Сьогодні» компанії запиту (ADR-0112). */
  readonly today: (companyId: string | null) => CalendarDate
}): HttpHandler {
  return mockEndpoint(baseUrl, DEAL_ENDPOINTS.forecast, async ({ request }) => {
    const scenario = scenarioFor(DEALS)
    const early = await applyScenario(scenario)
    if (early) return early
    const user = currentMockUser()
    if (!user) return unauthenticated()
    const access = mockRequestPermissions(request, user)
    if (access instanceof Response) return access
    const rules = db.accessOf(user, access.permissions)
    if (!mockGrantsRecords(rules, "read"))
      return forbidden(`Missing permission ${DEALS}:read`)
    const query = new URL(request.url).searchParams
    const invalid = invalidListParams(query, fields)
    if (invalid) return invalid
    if (scenario === "empty") return json({ data: [], total: 0 })
    const { companyId } = access
    const { filter } = fromSearchParams(query)
    const rows = forecastRows(db.select(filter, companyId, rules), {
      today: today(companyId),
      probabilities,
    })
    return json({ data: rows, total: rows.length })
  })
}
