/**
 * Конвертація ліда в моках модуля B2 (ADR-0117): `POST /leads/conversions` — клієнт, контакт і угода з ліда, лід
 * отримує посилання, стан `qualified` і нову версію. Повтор із тим самим `requestId` і тілом повертає першу
 * конвертацію без нових записів, з іншим тілом — 409 `request_id_reused` (ADR-0111). Контакт і клієнт — записи чужих
 * модулів: їх створює ціль `leadConversionTarget` зі сховища, яке дасть застосунок (демо — моки B1). Частина
 * `mocks.ts`.
 *
 * Моки однопотокові: усе перевіряється до першого запису, тож половини конвертації після відмови не лишається.
 */
import type { HttpHandler } from "msw/http"
import type { z } from "zod"

import { zodFieldErrors } from "@/lib/api-errors"
import { notFound, validation } from "@/lib/mock-account-state"
import { mockRequestPermissions } from "@/lib/mock-company-roles"
import { mockEndpoint, withoutBodyCheck } from "@/lib/mock-endpoint"
import { createRequestPrints } from "@/lib/mock-idempotency"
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
import type { MockTransitionActor } from "@/lib/mock-transitions"
import type { MockRecord, MockResourceDb } from "@/lib/mocks"

import {
  CONVERT_LEAD,
  DEAL_ENDPOINTS,
  LEADS,
  leadConversionRequestSchema,
  type Deal,
  type Lead,
  type LeadConversion,
} from "./contract"
import { forbidden } from "./mock-deal-rules"

/** Стан ліда після конвертації. */
const CONVERTED_LEAD_STATUS = "qualified"

/** Що конвертація пише в чужий запис: відповідальний ліда, без нього — хто конвертує. */
export interface LeadConversionContext {
  /** Клієнт конвертації (новий чи наявний): організація нового контакту. */
  readonly clientId: string | null
  readonly responsibleId: string
}

/** Ресурс, де конвертація створює чи знаходить запис (контакти, клієнти). */
export interface LeadConversionTarget {
  readonly resource: string
  canCreate(actor: MockTransitionActor): boolean
  /** Наявний запис, який людина бачить у компанії запиту. */
  exists(id: string, actor: MockTransitionActor): boolean
  /** Помилки полів нового запису без збереження; `undefined` — запис пройде. */
  check(
    lead: Lead,
    context: LeadConversionContext,
    actor: MockTransitionActor,
  ): Record<string, string> | undefined
  create(
    lead: Lead,
    context: LeadConversionContext,
    actor: MockTransitionActor,
  ): string
  /** Прибрати запис, створений цією конвертацією, коли наступний крок не вдався: сервер пише все або нічого. */
  remove(id: string): void
}

/**
 * Ціль конвертації зі сховища мок-ресурсу (`createContactsMocks(...).db.contacts`): `body` — запис із ліда, кіт додає
 * відповідального.
 */
export function leadConversionTarget<C extends MockRecord>({
  resource,
  db,
  body,
}: {
  readonly resource: string
  readonly db: MockResourceDb<C>
  readonly body: (
    lead: Lead,
    context: LeadConversionContext,
  ) => Record<string, unknown>
}): LeadConversionTarget {
  const recordOf = (lead: Lead, context: LeadConversionContext) => ({
    ...body(lead, context),
    responsibleId: context.responsibleId,
  })
  return {
    resource,
    canCreate: ({ user, permissions }) =>
      mockGrantsRecords(db.accessOf(user, permissions), "create"),
    exists: (id, { user, companyId, permissions }) =>
      db.select({ id }, companyId, db.accessOf(user, permissions)).length > 0,
    check: (lead, context, { user, companyId }) => {
      const prepared = db.prepare(recordOf(lead, context), companyId, user)
      return "fieldErrors" in prepared ? prepared.fieldErrors : undefined
    },
    create: (lead, context, { user, companyId }) => {
      const created = db.insert(recordOf(lead, context), companyId, user)
      if (!("record" in created))
        throw new Error(
          `Mock: ${resource} from lead ${lead.id}: ${JSON.stringify(created.fieldErrors)}`,
        )
      return created.record.id
    },
    remove: (id) => {
      db.remove(id)
    },
  }
}

/** Цілі конвертації: контакти й клієнти угоди (демо — організації й контакти B1). */
export interface LeadConversionMocks {
  readonly contacts: LeadConversionTarget
  readonly clients: LeadConversionTarget
}

/** Помилки полів з префіксом шляху тіла: `deal.title`. */
const prefixed = (prefix: string, errors: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(errors).map(([key, code]) => [`${prefix}.${key}`, code]),
  )

export function createLeadConversionHandler({
  baseUrl = "/api/v1",
  leads,
  deals,
  targets,
}: {
  readonly baseUrl?: string | undefined
  readonly leads: MockResourceDb<Lead>
  readonly deals: MockResourceDb<Deal>
  readonly targets: LeadConversionMocks
}): HttpHandler {
  const prints = createRequestPrints()
  /** Перша конвертація за ключем компанії: повтор повертає її. */
  const done = new Map<string, LeadConversion>()
  /**
   * Конвертація за ключем, поки вона є: лід досі має її час. Після скидання даних моків той самий ключ конвертує
   * заново, як оплата K4 після скидання.
   */
  const liveConversion = (key: string) => {
    const first = done.get(key)
    const isLive = leads
      .all()
      .some(
        (lead) =>
          lead.id === first?.leadId && lead.convertedAt === first.createdAt,
      )
    return isLive ? first : undefined
  }

  return mockEndpoint(
    baseUrl,
    DEAL_ENDPOINTS.convertLead,
    async ({ request }) => {
      const early = await applyScenario(scenarioFor(LEADS))
      if (early) return early
      const user = currentMockUser()
      if (!user) return unauthenticated()
      const access = mockRequestPermissions(request, user)
      if (access instanceof Response) return access
      const { companyId, permissions } = access
      const actor = { companyId, user, permissions }
      const rules = leads.accessOf(user, permissions)
      if (!mockGrantsRecords(rules, CONVERT_LEAD))
        return forbidden(`Missing permission ${LEADS}:${CONVERT_LEAD}`)
      const raw: unknown = await request.json().catch(() => undefined)
      const onceKey = `${companyId ?? ""}:${bodyField(raw, "requestId") ?? ""}`
      const first = liveConversion(onceKey)
      // Ключ уже давав конвертацію: те саме тіло — вона ж, без нових записів; інше — 409.
      if (first)
        return withoutBodyCheck(prints.conflict(onceKey, raw) ?? json(first))
      // Порядок відмов (ADR-0111): лід, якого немає, — 404, конвертований — 403, обидва раніше за 422 тіла.
      const leadId = bodyField(raw, "leadId")
      const [lead] = leadId
        ? leads.select({ id: leadId }, companyId, rules)
        : []
      if (leadId && !lead) return notFound()
      const denial = lead && mockDeniedAction(rules, lead, CONVERT_LEAD)
      if (denial) return forbidden(`Action ${CONVERT_LEAD} denied: ${denial}`)
      const parsed = leadConversionRequestSchema.safeParse(raw)
      if (!parsed.success) return validation(zodFieldErrors(parsed.error, raw))
      if (!lead) return notFound()
      const input = parsed.data
      const missing = missingCreateRights(input, targets, deals, actor)
      if (missing.length)
        return forbidden(`Missing permission ${missing.join(", ")}:create`)
      if (input.version !== lead.version)
        return errorResponse(409, {
          code: "conflict",
          message: "Version mismatch",
          current: withMockDeniedActions(rules, leads.card(lead)),
        })
      const plan = {
        input,
        lead,
        actor,
        responsibleId: lead.responsibleId ?? user.id,
      }
      const errors = conversionErrors(plan, targets, deals)
      if (Object.keys(errors).length) return validation(errors)
      const conversion = writeConversion(plan, targets, { leads, deals })
      done.set(onceKey, conversion)
      prints.remember(onceKey, raw)
      return json(conversion, { status: 201 })
    },
  )
}

/** Поле тіла до розбору всього тіла (ключ повтору, лід): нечинне — `undefined`. */
function bodyField(
  raw: unknown,
  key: "requestId" | "leadId",
): string | undefined {
  const value: unknown =
    typeof raw === "object" && raw !== null ? Reflect.get(raw, key) : undefined
  const parsed = leadConversionRequestSchema.shape[key].safeParse(value)
  return parsed.success ? parsed.data : undefined
}

/** Помилки полів угоди з ліда без збереження: `deal.title: required`. */
function dealErrors(
  deals: MockResourceDb<Deal>,
  body: Record<string, unknown>,
  { user, companyId }: MockTransitionActor,
) {
  const prepared = deals.prepare(body, companyId, user)
  return "fieldErrors" in prepared ? prefixed("deal", prepared.fieldErrors) : {}
}

function insertDeal(
  deals: MockResourceDb<Deal>,
  body: Record<string, unknown>,
  { user, companyId }: MockTransitionActor,
): string {
  const created = deals.insert(body, companyId, user)
  if (!("record" in created))
    throw new Error(
      `Mock: deal from lead: ${JSON.stringify(created.fieldErrors)}`,
    )
  return created.record.id
}

/** Що конвертує людина: розібране тіло, лід, хто діє й відповідальний нових записів. */
interface ConversionPlan {
  readonly input: z.output<typeof leadConversionRequestSchema>
  readonly lead: Lead
  readonly actor: MockTransitionActor
  readonly responsibleId: string
}

/** Ресурси, де конвертація створила б запис, а людина не має права `create`. */
function missingCreateRights(
  input: ConversionPlan["input"],
  targets: LeadConversionMocks,
  deals: MockResourceDb<Deal>,
  actor: MockTransitionActor,
): string[] {
  const dealRules = deals.accessOf(actor.user, actor.permissions)
  return [
    input.contact.mode === "new" &&
      !targets.contacts.canCreate(actor) &&
      targets.contacts.resource,
    input.client.mode === "new" &&
      !targets.clients.canCreate(actor) &&
      targets.clients.resource,
    input.deal && !mockGrantsRecords(dealRules, "create") && "deals",
  ].filter((resource): resource is string => Boolean(resource))
}

/** Угода з ліда: поля з тіла, стадія `new`, клієнт конвертації, відповідальний. */
const dealBodyOf = (
  { input, responsibleId }: ConversionPlan,
  clientId: string | null,
) => input.deal && { ...input.deal, status: "new", clientId, responsibleId }

/** 422 конвертації до першого запису: наявні записи, назва компанії, поля нових контакту, клієнта й угоди. */
function conversionErrors(
  plan: ConversionPlan,
  targets: LeadConversionMocks,
  deals: MockResourceDb<Deal>,
): Record<string, string> {
  const { input, lead, actor, responsibleId } = plan
  const existingClientId =
    input.client.mode === "existing" ? input.client.id : null
  const context = { clientId: existingClientId, responsibleId }
  const dealBody = dealBodyOf(plan, existingClientId)
  return {
    ...(input.contact.mode === "existing" &&
    !targets.contacts.exists(input.contact.id, actor)
      ? { "contact.id": "invalid" }
      : {}),
    ...(input.client.mode === "existing" &&
    !targets.clients.exists(input.client.id, actor)
      ? { "client.id": "invalid" }
      : {}),
    ...(input.client.mode === "new" && !lead.organizationName.trim()
      ? { "client.mode": "invalid" }
      : {}),
    ...(input.client.mode === "new"
      ? prefixed("client", targets.clients.check(lead, context, actor) ?? {})
      : {}),
    ...(input.contact.mode === "new"
      ? prefixed("contact", targets.contacts.check(lead, context, actor) ?? {})
      : {}),
    ...(dealBody ? dealErrors(deals, dealBody, actor) : {}),
  }
}

/**
 * Записи конвертації по черзі (клієнт, контакт, угода) і позначка на ліді; перевірено заздалегідь. Збій посередині
 * прибирає вже створені записи: конвертація відбувається вся або ніяк, і повтор не дає дублікатів.
 */
function writeConversion(
  plan: ConversionPlan,
  targets: LeadConversionMocks,
  {
    leads,
    deals,
  }: { leads: MockResourceDb<Lead>; deals: MockResourceDb<Deal> },
): LeadConversion {
  const { input, lead, actor, responsibleId } = plan
  const undo: (() => void)[] = []
  const created = (id: string, remove: (id: string) => unknown) => {
    undo.unshift(() => remove(id))
    return id
  }
  try {
    const clientId =
      input.client.mode === "new"
        ? created(
            targets.clients.create(
              lead,
              { clientId: null, responsibleId },
              actor,
            ),
            (id) => targets.clients.remove(id),
          )
        : input.client.mode === "existing"
          ? input.client.id
          : null
    const contactId =
      input.contact.mode === "new"
        ? created(
            targets.contacts.create(lead, { clientId, responsibleId }, actor),
            (id) => targets.contacts.remove(id),
          )
        : input.contact.id
    const dealBody = dealBodyOf(plan, clientId)
    const dealId = dealBody
      ? created(insertDeal(deals, dealBody, actor), (id) => deals.remove(id))
      : null
    return markConverted(leads, lead, { contactId, clientId, dealId })
  } catch (error) {
    for (const step of undo) step()
    throw error
  }
}

/** Позначка на ліді: посилання на записи, час конвертації й стан «Кваліфікований». */
function markConverted(
  leads: MockResourceDb<Lead>,
  lead: Lead,
  {
    contactId,
    clientId,
    dealId,
  }: {
    readonly contactId: string
    readonly clientId: string | null
    readonly dealId: string | null
  },
): LeadConversion {
  const createdAt = new Date().toISOString()
  const patched = leads.patch(lead.id, {
    contactId,
    clientId,
    dealId,
    convertedAt: createdAt,
    status: CONVERTED_LEAD_STATUS,
  })
  if (!patched || "fieldErrors" in patched)
    throw new Error(`Mock: cannot mark lead ${lead.id} converted`)
  return {
    id: `conversion-${lead.id}`,
    leadId: lead.id,
    contactId,
    clientId,
    dealId,
    createdAt,
  }
}
