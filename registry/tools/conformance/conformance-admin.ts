/**
 * Адреси керування (люди, ролі, запрошення, безпека, журнал, вебхуки, компанія, нумерація, закритий період):
 * кому вони відмовляють ще до того, як дивляться на ціль чи тіло (ADR-0014, ADR-0036), і яка дія просить пароль ще раз (ADR-0040).
 */
import { ACCOUNT_ENDPOINTS } from "@/lib/account"
import { AUDIT_ENDPOINTS } from "@/lib/audit"
import { AUTH_ENDPOINTS } from "@/lib/auth-core"
import { COMPANY_ENDPOINTS } from "@/lib/company"
import type { Endpoint, EndpointMap } from "@/lib/endpoints"
import { INVITATION_ENDPOINTS } from "@/lib/invitations"
import { NUMBERING_ENDPOINTS } from "@/lib/numbering"
import { PERIOD_LOCK_ENDPOINTS } from "@/lib/period-lock"
import { RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"
import { ROLE_ENDPOINTS } from "@/lib/roles"
import {
  SECURITY_ENDPOINTS,
  securityPolicyResponseSchema,
} from "@/lib/security-policy"
import { WEBHOOK_ENDPOINTS } from "@/lib/webhooks"

import {
  ConformanceFailure,
  ConformanceSkip,
  expectError,
  expectFieldError,
  expectRule,
  expectStatus,
  inBatches,
  replyText,
  type ConformanceClient,
  type Reply,
  type SendOptions,
} from "./conformance-http"
import { newAddress, revokeAll } from "./conformance-invitations"
import {
  uniqueMark,
  type ConformanceSession,
  type Scenario,
} from "./conformance-scenario"
import { projectEndpoints } from "./conformance-session"
import {
  askTeam,
  personId,
  restoreAccess,
  ROLE_ADDRESSES,
  rolesOf,
  seededRole,
  withCleanup,
  withColleague,
} from "./conformance-team"

const ADMIN_ENDPOINTS: ReadonlySet<Endpoint> = new Set(
  [
    ROLE_ENDPOINTS,
    INVITATION_ENDPOINTS,
    SECURITY_ENDPOINTS,
    AUDIT_ENDPOINTS,
    WEBHOOK_ENDPOINTS,
    COMPANY_ENDPOINTS,
    NUMBERING_ENDPOINTS,
    PERIOD_LOCK_ENDPOINTS,
  ].flatMap((endpoints: EndpointMap) => Object.values(endpoints)),
)
/** Реквізити компанії (ADR-0014) й дату закриття (ADR-0069) бачить кожен її працівник. */
const OPEN_TO_ALL: ReadonlySet<Endpoint> = new Set<Endpoint>([
  COMPANY_ENDPOINTS.get,
  PERIOD_LOCK_ENDPOINTS.one,
])

type AdminCall = readonly [endpoint: Endpoint, options: SendOptions]

/**
 * Запити на адреси керування з ціллю, якої немає, і порожнім тілом: відмова через право чи компанію приходить
 * раніше за 404 і 422, а сервер із вадою нікого із засіву не вилучить.
 */
export function adminCalls(
  { driver }: ConformanceSession,
  isChecked: (endpoint: Endpoint) => boolean,
): AdminCall[] {
  const endpoints = projectEndpoints(
    driver,
    (endpoint) => ADMIN_ENDPOINTS.has(endpoint) && isChecked(endpoint),
  )
  if (!endpoints.length)
    throw new ConformanceSkip("адрес керування в проекті немає")
  const params = { id: crypto.randomUUID(), kind: "logo" }
  return endpoints.map((endpoint) => [
    endpoint,
    { params, ...(endpoint.request ? { body: {} } : {}) },
  ])
}

/** Кожен запит — 403 `forbidden`; у звіті всі, де інакше, а не перший. */
export async function expectAllForbidden(
  calls: readonly AdminCall[],
  client: ConformanceClient,
  companyId: string,
  who: string,
): Promise<void> {
  const replies = await inBatches(calls, ([endpoint, options]) =>
    client.send(endpoint, { ...options, companyId }),
  )
  const open = replies.filter(({ status }) => status !== 403)
  if (open.length)
    throw new ConformanceFailure(
      `${who}: очікували 403 раніше за 404 і 422:\n${open
        .map((reply) => `${reply.address} → ${replyText(reply)}`)
        .join("\n")}`,
    )
  for (const reply of replies) expectError(reply, "forbidden")
}

/** Дії, які дають права чи відбирають доступ; ціль і тіло правильні, тож лишається тільки пароль. */
async function guardedActions(
  session: ConformanceSession,
): Promise<AdminCall[]> {
  const id = await personId(session, "colleague")
  const { id: empty } = await seededRole(session, "empty")
  const target = { params: { id }, body: { reason: uniqueMark() } }
  const { blockUser, unblockUser, resetFactors } = SECURITY_ENDPOINTS
  const actions: AdminCall[] = [
    [
      INVITATION_ENDPOINTS.create,
      { body: { email: newAddress(), roles: [empty] } },
    ],
    [blockUser, target],
    [unblockUser, { params: { id } }],
    [resetFactors, target],
    [
      AUTH_ENDPOINTS.impersonate,
      { body: { userId: id, reason: uniqueMark() } },
    ],
    // Сервер із вадою лише надішле код на вигадану адресу: email без нього не зміниться.
    [AUTH_ENDPOINTS.changeEmail, { body: { email: newAddress() } }],
  ]
  return presentOf(session, actions)
}

/** Дії з цього переліку, які проект має. */
function presentOf<Call extends readonly [Endpoint, ...unknown[]]>(
  { driver }: ConformanceSession,
  calls: readonly Call[],
): Call[] {
  const present = projectEndpoints(driver, (endpoint) =>
    calls.some(([action]) => action === endpoint),
  )
  return calls.filter(([endpoint]) => present.includes(endpoint))
}

/** Дія з паролем, поле, якого в тілі бракує, і решта запиту. */
type IncompleteCall = readonly [
  endpoint: Endpoint,
  field: string,
  options: SendOptions,
]

/** Ті самі дії з порожнім обов'язковим полем: права на них «Власник» має, а виконати їх не можна. */
async function incompleteActions(
  session: ConformanceSession,
): Promise<IncompleteCall[]> {
  const id = await personId(session, "colleague")
  const { blockUser, resetFactors } = SECURITY_ENDPOINTS
  const target = { params: { id }, body: { reason: "" } }
  const actions: IncompleteCall[] = [
    [blockUser, "reason", target],
    [resetFactors, "reason", target],
    [
      AUTH_ENDPOINTS.impersonate,
      "reason",
      { body: { userId: id, reason: "" } },
    ],
    [INVITATION_ENDPOINTS.create, "email", { body: { email: "", roles: [] } }],
    [
      ACCOUNT_ENDPOINTS.createApiToken,
      "name",
      { body: { name: "", scopes: [], expiresInDays: 30 } },
    ],
    [
      WEBHOOK_ENDPOINTS.create,
      "url",
      { body: { url: "", events: [], active: true } },
    ],
  ]
  return presentOf(session, actions)
}

export const ADMIN_SCENARIOS = [
  {
    id: "admin.rights",
    title:
      "роль без права на людей, ролі, компанію й журнал — 403 на кожній їхній адресі",
    norm: "RIGHTS-1.2",
    async run(session) {
      const calls = adminCalls(
        session,
        (endpoint) => !OPEN_TO_ALL.has(endpoint),
      )
      // У «Південь» та сама людина може все: сервер, що бере права типової компанії, пропустив би її.
      const viewer = await session.as("viewer")
      await expectAllForbidden(
        calls,
        viewer.client,
        viewer.companyId("north"),
        "Без права",
      )
    },
  },
  {
    id: "admin.membership",
    title:
      "компанія, у якій людина не працює, — 403 на кожній адресі керування, хоч у своїй вона може все",
    norm: "RIGHTS-2.2",
    async run(session) {
      const calls = adminCalls(session, () => true)
      const people: AdminCall[] = session.driver.people
        ? [
            [RESOURCE_ENDPOINTS.list, { params: { resource: "users" } }],
            [
              RESOURCE_ENDPOINTS.one,
              {
                params: {
                  resource: "users",
                  id: await personId(session, "colleague"),
                },
              },
            ],
          ]
        : []
      const { companyId } = await session.as("owner")
      await expectAllForbidden(
        [...calls, ...people],
        (await session.as("stranger")).client,
        companyId("north"),
        "Чужа компанія",
      )
    },
  },
  {
    id: "admin.policy",
    title:
      "політика безпеки одна на застосунок: керівник компанії її лише бачить",
    norm: "RIGHTS-12.4",
    needs: [SECURITY_ENDPOINTS.policy, SECURITY_ENDPOINTS.updatePolicy],
    async run(session) {
      const seen = await askTeam(session, SECURITY_ENDPOINTS.policy)
      expectStatus(seen, 200)
      const { policy, canUpdate } = securityPolicyResponseSchema.parse(
        seen.body,
      )
      expectRule(seen, canUpdate !== true, "`canUpdate` не `true`")
      // Та сама політика: сервер із вадою нічого не змінить.
      expectError(
        await askTeam(session, SECURITY_ENDPOINTS.updatePolicy, {
          body: policy,
        }),
        "forbidden",
      )
    },
  },
  {
    id: "admin.policy-read",
    title: "хто має право змінювати політику безпеки, той її й бачить",
    norm: "RIGHTS-12.4",
    needs: [SECURITY_ENDPOINTS.policy, ...ROLE_ADDRESSES],
    async run(session) {
      const { resources } = await rolesOf(session)
      const isListed = resources.some(
        ({ id, actions }) =>
          id === "security" && actions.some((action) => action.id === "update"),
      )
      if (!isListed)
        throw new ConformanceSkip("права `security:update` каталог не має")
      const call = { person: "colleague" } as const
      await withColleague(session, ["security:update"], async () => {
        const seen = await askTeam(session, SECURITY_ENDPOINTS.policy, call)
        expectStatus(seen, 200)
      })
      expectError(
        await askTeam(session, SECURITY_ENDPOINTS.policy, call),
        "forbidden",
      )
    },
  },
  {
    id: "admin.reauth-last",
    title:
      "пароль просять останнім: незаповнене поле — 422 одразу, без підтвердження",
    norm: "RIGHTS-4.2",
    needs: [SECURITY_ENDPOINTS.userAccess, SECURITY_ENDPOINTS.unblockUser],
    async run(session) {
      const actions = await incompleteActions(session)
      if (!actions.length)
        throw new ConformanceSkip("дій із паролем і полями в проекті немає")
      const id = await personId(session, "colleague")
      const actor = await session.signIn("owner")
      await withCleanup(
        session,
        async () => {
          for (const [endpoint, field, options] of actions)
            expectFieldError(
              await askTeam(session, endpoint, { ...options, actor }),
              field,
              "required",
            )
        },
        // Сервер із вадою заблокував би й без причини.
        () => restoreAccess(session, "colleague", id),
      )
    },
  },
  {
    id: "admin.reauth",
    title:
      "запросити, заблокувати, розблокувати, скинути другий крок, «Увійти як…» і змінити свій email — лише з паролем ще раз; хибний пароль нічого не відкриває",
    norm: "RIGHTS-4.3",
    needs: [
      ROLE_ENDPOINTS.list,
      SECURITY_ENDPOINTS.userAccess,
      SECURITY_ENDPOINTS.unblockUser,
    ],
    async run(session) {
      const actions = await guardedActions(session)
      const id = await personId(session, "colleague")
      // Новий вхід: підтвердження з інших сценаріїв діє лише в тій сесії.
      const actor = await session.signIn("owner")
      const expectAsked = async () => {
        for (const [endpoint, options] of actions) {
          const reply: Reply = await askTeam(session, endpoint, {
            ...options,
            actor,
          })
          expectError(reply, "reauth_required")
        }
      }
      await withCleanup(
        session,
        async () => {
          await expectAsked()
          // Свій спосіб підтвердження проекту може бути без пароля.
          if (session.driver.reauth) return
          const wrong = await actor.client.send(AUTH_ENDPOINTS.reauth, {
            body: { password: `${session.driver.password}-` },
          })
          expectFieldError(wrong, "password", "invalid")
          await expectAsked()
        },
        async () => {
          await restoreAccess(session, "colleague", id)
          // Запрошення, яке сервер із вадою таки надіслав.
          for (const [endpoint, { body }] of actions)
            if (endpoint === INVITATION_ENDPOINTS.create)
              await revokeAll(session, (body as { email: string }).email)
        },
      )
    },
  },
] as const satisfies readonly Scenario[]
