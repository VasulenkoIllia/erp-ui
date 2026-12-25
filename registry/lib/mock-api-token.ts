/**
 * Запит токеном API в моках (ADR-0012, ADR-0036, ADR-0127): `Authorization: Bearer <токен>` замість сесії.
 *
 * - Токен працює лише із записами: список, картка, `POST`, `PATCH` і `DELETE` ресурсу з його переліку прав. Решта
 *   адрес (люди, ролі, налаштування, профіль, самі токени, масові дії, дії документа) — 403.
 * - Права — перетин прав токена з поточними правами власника в компанії, де токен створили; інша компанія
 *   в `X-Company-Id` — 403, без заголовка діє компанія токена.
 * - Невідомий, відкликаний, прострочений токен і токен заблокованої людини — 401.
 *
 * Журнал моків токена не знає: зміну підписує людина із сесії, а без неї — система. Справжній сервер називає сам
 * токен (`actor.type: "api_token"`, ADR-0013).
 */
import { COMPANY_HEADER } from "@/registry/lib/api"
import type { Endpoint } from "@/registry/lib/endpoints"
import { loadState, type MockApiToken } from "@/registry/lib/mock-account-state"
import {
  mockActorPermissions,
  mockRequestPermissions,
} from "@/registry/lib/mock-company-roles"
import {
  currentMockUser,
  errorResponse,
  mockUsersList,
  unauthenticated,
  type MockUser,
} from "@/registry/lib/mock-server"
import { canGrant, SERVICE_RESOURCES } from "@/registry/lib/roles"

/** Токени моків починаються з `erp_`: свій `Bearer` проекту (сесія без cookie) моки, як і раніше, не читають. */
const BEARER = /^Bearer (erp_\S+)$/i
const OWN = ":own"

/** Адреси записів: `/notes` і `/notes/:id`, зокрема з власним описом модуля (`POST /sales-payments`). */
const RECORDS_PATH = /^\/([\w-]+)(?:\/:id)?$/

interface TokenOwner {
  readonly user: MockUser
  readonly token: MockApiToken
}

const forbidden = (message: string) =>
  errorResponse(403, { code: "forbidden", message })

const isExpired = ({ expiresAt }: MockApiToken) =>
  expiresAt !== null && Date.parse(expiresAt) <= Date.now()

/** Чий токен у запиті: 401 — токен не діє, `null` — запит без токена. */
function tokenOf(request: Request): TokenOwner | Response | null {
  const secret = BEARER.exec(request.headers.get("Authorization") ?? "")?.[1]
  if (!secret) return null
  for (const user of mockUsersList()) {
    const { apiTokens, blocked } = loadState(user)
    const token = apiTokens.find((item) => item.secret === secret)
    if (token && !blocked && !isExpired(token)) return { user, token }
  }
  return unauthenticated()
}

/** Право токена, яким воно лишилось у власника: «Усі» могло стати «Свої» або зникнути. */
function currentScope(scope: string, permissions: readonly string[]) {
  if (canGrant(permissions, [scope])) return [scope]
  const own = `${scope}${OWN}`
  return !scope.endsWith(OWN) && canGrant(permissions, [own]) ? [own] : []
}

/** Хто діє в запиті до записів, у якій компанії й з якими правами: за токеном, а без нього — за сесією. */
export function mockRequestAccess(
  request: Request,
):
  | { user: MockUser; companyId: string | null; permissions: string[] }
  | Response {
  const owner = tokenOf(request)
  if (owner instanceof Response) return owner
  if (!owner) {
    const user = currentMockUser(request)
    if (!user) return unauthenticated()
    const access = mockRequestPermissions(request, user)
    return access instanceof Response ? access : { user, ...access }
  }
  const { user, token } = owner
  const companyId = token.companyId ?? null
  if ((request.headers.get(COMPANY_HEADER) ?? companyId) !== companyId)
    return forbidden("The token belongs to another company")
  const now = mockActorPermissions(user, companyId)
  const permissions = token.scopes.flatMap((scope) => currentScope(scope, now))
  return { user, companyId, permissions }
}

/** Адреса, куди з токеном не можна: 403 ще до обробника (`setMockRequestGate`); `null` — можна чи токена немає. */
export function mockTokenGate(
  request: Request,
  endpoint: Endpoint,
  resource: string | undefined,
): Response | null {
  if (endpoint.access === "guest") return null
  const owner = tokenOf(request)
  if (!owner || owner instanceof Response) return owner
  const path = endpoint.path.replace(
    "/:resource",
    `/${resource ?? ":resource"}`,
  )
  const [, records] = RECORDS_PATH.exec(path) ?? []
  const isOpen =
    records !== undefined &&
    !SERVICE_RESOURCES.has(records) &&
    owner.token.scopes.some((scope) => scope.startsWith(`${records}:`))
  return isOpen
    ? null
    : forbidden("An API token works only with the records it has rights to")
}
