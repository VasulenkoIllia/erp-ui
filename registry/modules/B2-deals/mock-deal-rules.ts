/**
 * Правила угоди в моках модуля B2 (ADR-0117): причина програшу з довідника A6 і пропозиція з угоди
 * (`POST /deals/:id/quote`). Частина `mocks.ts`: застосунок їх окремо не бере.
 */
import type { HttpHandler } from "msw/http"

import { notFound, validation } from "@/lib/mock-account-state"
import { mockRequestPermissions } from "@/lib/mock-company-roles"
import { mockEndpoint } from "@/lib/mock-endpoint"
import { scenarioFor } from "@/lib/mock-scenarios"
import {
  mockDeniedAction,
  mockGrantsRecords,
  withMockDeniedActions,
} from "@/lib/mock-scope"
import {
  applyScenario,
  currentMockUser,
  errorResponse,
  json,
  unauthenticated,
} from "@/lib/mock-server"
import type { MockCreatedDocument } from "@/lib/mock-transitions"
import type { MockResourceDb, MockWrite } from "@/lib/mocks"
import {
  RECORD_DENIAL_REASONS,
  type RecordDeniedActions,
} from "@/lib/record-access"

import {
  CREATE_QUOTE,
  DEAL_ENDPOINTS,
  dealQuoteRequestSchema,
  DEALS,
  LOST_DEAL_STATUS,
  type Deal,
} from "./contract"

/** Причина довідника A6, як її бачить правило програшу. */
export interface DealsMockReason {
  readonly kind: string
  readonly commentRequired: boolean
  readonly active: boolean
}

/** Довідник причин для моків угод: демо бере сховище модуля A6 (`dictionaries.db.reasons`). */
export interface DealsMockReasons {
  /** Причина компанії `companyId` за `id`; іншої компанії чи невідома — `undefined`. */
  find(id: string, companyId: string | null): DealsMockReason | undefined
}

/**
 * 422 запису угоди, що після нього стоїть у «Програно»: без причини, з причиною вимкненою, іншого виду чи іншої
 * компанії, без коментаря, якого причина вимагає. Без довідника (`reasons`) — лише наявність причини. Перевіряється
 * нове значення: зміна інших полів програної угоди не падає, коли причину потім вимкнули.
 */
export function lostReasonErrors(
  next: Readonly<Record<string, unknown>>,
  write: MockWrite<Deal>,
  { kind, reasons }: { kind: string; reasons: DealsMockReasons | undefined },
): Record<string, string> | undefined {
  if (next.status !== LOST_DEAL_STATUS) return undefined
  const { previous } = write
  const isUnchanged =
    previous?.status === LOST_DEAL_STATUS &&
    previous.lostReasonId === next.lostReasonId &&
    previous.lostComment === next.lostComment
  if (isUnchanged) return undefined
  const id = next.lostReasonId
  if (typeof id !== "string" || !id) return { lostReasonId: "required" }
  if (!reasons) return undefined
  const reason = reasons.find(id, write.companyId)
  if (!reason?.active || reason.kind !== kind)
    return { lostReasonId: "invalid" }
  const comment =
    typeof next.lostComment === "string" ? next.lostComment.trim() : ""
  return reason.commentRequired && !comment
    ? { lostComment: "required" }
    : undefined
}

/** Угода не в «Програно» з причиною: сервер очищує причину й коментар тією ж зміною. */
export function clearStaleLostReason(
  db: MockResourceDb<Deal>,
  deal: Deal | undefined,
): void {
  if (!deal || deal.status === LOST_DEAL_STATUS) return
  if (deal.lostReasonId === null && deal.lostComment === "") return
  const result = db.patch(deal.id, { lostReasonId: null, lostComment: "" })
  if (result && "fieldErrors" in result)
    throw new Error(
      `Mock: cannot clear lost reason of ${deal.id}: ${JSON.stringify(result.fieldErrors)}`,
    )
}

/** Угода з пропозицією: другої не створюють (`quote: linked`, ADR-0117). */
export const dealQuoteDenials = (
  deal: Deal,
): RecordDeniedActions | undefined =>
  deal.quoteId ? { [CREATE_QUOTE]: RECORD_DENIAL_REASONS.linked } : undefined

/** 403 моків модуля: бракує права чи запис забороняє дію. */
export const forbidden = (message: string) =>
  errorResponse(403, { code: "forbidden", message })

/**
 * `POST /deals/:id/quote` з `version`: пропозиція-чернетка з клієнтом угоди (`quotes` — моки модуля B3), `quoteId`
 * угоди. Порядок відмов — право, запис (404), позначка (403), версія (409), клієнт (422).
 */
export function createDealQuoteHandler({
  baseUrl = "/api/v1",
  db,
  quotes,
}: {
  readonly baseUrl?: string | undefined
  readonly db: MockResourceDb<Deal>
  readonly quotes: MockCreatedDocument<Deal>
}): HttpHandler {
  return mockEndpoint(
    baseUrl,
    DEAL_ENDPOINTS.quote,
    async ({ request, params }) => {
      const early = await applyScenario(scenarioFor(DEALS))
      if (early) return early
      const user = currentMockUser()
      if (!user) return unauthenticated()
      const access = mockRequestPermissions(request, user)
      if (access instanceof Response) return access
      const { companyId, permissions } = access
      const actor = { companyId, user, permissions }
      const rules = db.accessOf(user, permissions)
      if (!mockGrantsRecords(rules, CREATE_QUOTE) || !quotes.canCreate(actor))
        return forbidden(
          `Missing permission ${DEALS}:${CREATE_QUOTE} or ${quotes.resource}:create`,
        )
      const [deal] = db.select({ id: String(params.id) }, companyId, rules)
      if (!deal) return notFound()
      const denial = mockDeniedAction(rules, deal, CREATE_QUOTE)
      if (denial) return forbidden(`Action ${CREATE_QUOTE} denied: ${denial}`)
      const body = dealQuoteRequestSchema.safeParse(
        await request.json().catch(() => undefined),
      )
      if (!body.success) return validation({ version: "required" })
      if (body.data.version !== deal.version)
        return errorResponse(409, {
          code: "conflict",
          message: "Version mismatch",
          current: withMockDeniedActions(rules, db.card(deal)),
        })
      if (!deal.clientId) return validation({ clientId: "required" })
      const created = quotes.create(deal, actor)
      if ("fieldErrors" in created) return validation(created.fieldErrors)
      const linked = db.patch(deal.id, { quoteId: created.id })
      if (!linked || "fieldErrors" in linked)
        throw new Error(`Mock: cannot link quote ${created.id} to ${deal.id}`)
      return json(created.card, { status: 201 })
    },
  )
}
