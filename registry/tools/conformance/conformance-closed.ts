/**
 * Що закрито під «Увійти як…» (ADR-0010, ADR-0127): перелік іде з `errors` запису адреси, тож нова закрита адреса
 * перевіряється сама. Сценарії — `conformance-impersonation`.
 */
import { ACCOUNT_ENDPOINTS } from "@/lib/account"
import { AUTH_ENDPOINTS } from "@/lib/auth-core"
import type { Endpoint } from "@/lib/endpoints"
import { SECURITY_ENDPOINTS } from "@/lib/security-policy"

import {
  ConformanceFailure,
  ConformanceSkip,
  expectStatus,
  inBatches,
  replyText,
  type Reply,
} from "./conformance-http"
import { ACCEPTING, acceptedPerson, missingMail } from "./conformance-joining"
import {
  uniqueMark,
  type ConformanceSession,
  type SignedIn,
} from "./conformance-scenario"
import type { ConformancePersonKey } from "./conformance-seed"
import { absentAddresses, projectEndpoints } from "./conformance-session"
import { changeTeam, personId, seededRole } from "./conformance-team"

const CLOSED_CODE = "impersonation_forbidden"

/** Новий вхід, який почав роботу від імені людини «Північ» із цим `id`. */
async function startedIn(
  session: ConformanceSession,
  admin: ConformancePersonKey,
  userId: string,
  reason = uniqueMark(),
): Promise<SignedIn> {
  const actor = await session.signIn(admin)
  expectStatus(
    await changeTeam(session, AUTH_ENDPOINTS.impersonate, {
      actor,
      body: { userId, reason },
    }),
    204,
  )
  return actor
}

export const startedAs = async (
  session: ConformanceSession,
  admin: ConformancePersonKey,
  target: ConformancePersonKey,
  reason?: string,
) => startedIn(session, admin, await personId(session, target), reason)

/**
 * Адреси, закриті під «Увійти як…» (`errors` запису адреси). Прийняття запрошення спершу питає чинний токен, а політику
 * безпеки й без «Увійти як…» змінює лише адміністратор платформи: там відмова була б з іншої причини.
 */
const closedEndpoints = ({ driver }: ConformanceSession) =>
  projectEndpoints(
    driver,
    (endpoint) =>
      endpoint.errors?.includes(CLOSED_CODE) === true &&
      endpoint !== AUTH_ENDPOINTS.inviteAccept &&
      endpoint !== SECURITY_ENDPOINTS.updatePolicy,
  )

/** Запити з ціллю, якій сервер із вадою не зашкодить: роль сценарію, порожнє тіло. */
async function openedOf(
  { client, companyId }: SignedIn,
  endpoints: readonly Endpoint[],
  id: string,
): Promise<Reply[]> {
  const replies = await inBatches(endpoints, (endpoint) =>
    client.send(endpoint, {
      companyId: companyId("north"),
      params: { id, kind: "logo" },
      ...(endpoint.request ? { body: {} } : {}),
    }),
  )
  return replies.filter(
    ({ body }) => (body as { code?: unknown } | null)?.code !== CLOSED_CODE,
  )
}

/** Другий крок без пароля й кінець акаунта: людині із засіву цього не повернути. */
const LASTING: ReadonlySet<Endpoint> = new Set<Endpoint>([
  ACCOUNT_ENDPOINTS.enableEmail,
  AUTH_ENDPOINTS.deleteAccount,
])

/** Незворотне пробуємо лише від імені щойно запрошеної людини; немає пошти — рядок у підсумку. */
async function openedForGuest(
  session: ConformanceSession,
  endpoints: readonly Endpoint[],
): Promise<Reply[]> {
  const reason =
    missingMail(session.driver) ?? absentAddresses(session.driver, ACCEPTING)
  if (reason) {
    const names = endpoints.map(({ method, path }) => `${method} ${path}`)
    session.notes.add(
      `impersonation.denied: не перевірено ${names.join(", ")}, бо ${reason}`,
    )
    return []
  }
  const empty = await seededRole(session, "empty")
  const { me } = await acceptedPerson(session, [empty.id])
  const actor = await startedIn(session, "owner", me.id)
  return openedOf(actor, endpoints, me.id)
}

/** Кожна закрита адреса відмовляє саме через «Увійти як…»: право на неї людина має. */
export async function expectClosed(
  session: ConformanceSession,
  actor: SignedIn,
  id: string,
): Promise<void> {
  const closed = closedEndpoints(session)
  if (!closed.length)
    throw new ConformanceSkip("закритих адрес у проекті немає")
  const lasting = closed.filter((endpoint) => LASTING.has(endpoint))
  const open = await openedOf(
    actor,
    closed.filter((endpoint) => !LASTING.has(endpoint)),
    id,
  )
  if (lasting.length) open.push(...(await openedForGuest(session, lasting)))
  if (open.length)
    throw new ConformanceFailure(
      `Під «Увійти як…» очікували 403 ${CLOSED_CODE}:\n${open
        .map((reply) => `${reply.address} → ${replyText(reply)}`)
        .join("\n")}`,
    )
}
