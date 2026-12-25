/**
 * «Увійти як…» (ADR-0011, ADR-0034, ADR-0040): у кого адміністратор може зайти, що бачить від її імені, чого не може
 * зробити й що лишається в журналі. Кожен сценарій починає з нового входу: сесію адміністратора підмінює робота від
 * імені іншого, а підтвердження пароля діє лише в тій сесії, де його дали.
 */
import { AUDIT_ENDPOINTS, type AuditPage } from "@/lib/audit"
import { AUTH_ENDPOINTS, meSchema } from "@/lib/auth-core"
import type { Endpoint } from "@/lib/endpoints"
import { RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"
import { SECURITY_ENDPOINTS } from "@/lib/security-policy"

import { expectClosed, startedAs } from "./conformance-closed"
import {
  ConformanceSkip,
  expectError,
  expectFieldError,
  expectRule,
  expectStatus,
  recordOf,
} from "./conformance-http"
import {
  query,
  uniqueMark,
  type ConformanceSession,
  type Scenario,
  type SignedIn,
} from "./conformance-scenario"
import type { ConformancePersonKey } from "./conformance-seed"
import {
  askTeam,
  changeTeam,
  missingReauth,
  personId,
  readRights,
  restoreAccess,
  ROLE_ADDRESSES,
  rolesOf,
  withCleanup,
  withColleague,
} from "./conformance-team"

const { impersonate, stopImpersonation } = AUTH_ENDPOINTS
const BOTH: readonly Endpoint[] = [impersonate, stopImpersonation]
/** Право, з яким людина сама може заходити в інших: у неї зайти не можна. */
const IMPERSONATE_RIGHT = "users:impersonate"

/** Профіль у цій сесії зараз; без компанії — яку обере сервер. */
async function profileIn({ client }: SignedIn, companyId?: string) {
  const reply = await client.send(AUTH_ENDPOINTS.me, { companyId })
  expectStatus(reply, 200)
  return { reply, me: meSchema.parse(reply.body) }
}

/** Усі права каталогу, крім самого «Увійти як…»: відмова тоді — лише через роботу від імені іншого. */
async function catalogRights(session: ConformanceSession): Promise<string[]> {
  const { resources } = await rolesOf(session)
  return resources
    .flatMap(({ id, actions }) => actions.map((action) => `${id}:${action.id}`))
    .filter((right) => right !== IMPERSONATE_RIGHT)
}

/** Подія журналу «Північ», яку бачить «Власник». */
async function eventOf(
  session: ConformanceSession,
  filter: Readonly<Record<string, string>>,
  isExpected: (event: AuditPage["data"][number]) => boolean,
  expected: string,
): Promise<void> {
  const reply = await askTeam(session, AUDIT_ENDPOINTS.events, {
    query: query(filter),
  })
  expectStatus(reply, 200)
  expectRule(reply, (reply.body as AuditPage).data.some(isExpected), expected)
}

export const IMPERSONATION_SCENARIOS = [
  {
    id: "impersonation.limits",
    title:
      "«Увійти як…»: без права, у сильнішого, в іншого адміністратора — 403, чужої компанії — 404, у себе й без причини — 422; пароля тоді не просять",
    norm: "RIGHTS-10.1",
    needs: [...BOTH, ...ROLE_ADDRESSES],
    async run(session) {
      const [probe] = session.driver.resources
      if (!probe) throw new ConformanceSkip("ресурсів у драйвері немає")
      const attempt = async (
        admin: SignedIn,
        target: ConformancePersonKey,
        reason = uniqueMark(),
      ) =>
        askTeam(session, impersonate, {
          actor: admin,
          body: { userId: await personId(session, target), reason },
        })
      const viewer = await session.signIn("viewer")
      expectError(await attempt(viewer, "colleague"), "forbidden")
      const manager = await session.signIn("manager")
      expectError(await attempt(manager, "owner"), "forbidden")
      // У «Північ» «Глядач» слабший, та в «Південь» він може все, а «Керівник» там не працює.
      expectError(await attempt(manager, "viewer"), "forbidden")
      // «Колега» ні в кого не заходить і ніде більше не працює: лишається тільки право, якого «Керівник» не має.
      await withColleague(session, [`${probe.resource}:create`], async () => {
        expectError(await attempt(manager, "colleague"), "forbidden")
      })
      const owner = await session.signIn("owner")
      expectError(await attempt(owner, "manager"), "forbidden")
      expectError(await attempt(owner, "stranger"), "not_found")
      expectFieldError(await attempt(owner, "owner"), "userId", "invalid")
      expectFieldError(
        await attempt(owner, "colleague", ""),
        "reason",
        "required",
      )
    },
  },
  {
    id: "impersonation.session",
    title:
      "від імені людини діють її права, а профіль називає адміністратора; повернення відновлює його сесію, але не підтвердження паролем, а вдруге — 409",
    norm: "RIGHTS-10.2",
    needs: [...BOTH, ...ROLE_ADDRESSES],
    async run(session) {
      const [probe] = session.driver.resources
      if (!probe) throw new ConformanceSkip("ресурсів у драйвері немає")
      const bench = session.resource(probe)
      const id = await personId(session, "colleague")
      await withColleague(session, readRights(session), async () => {
        const actor = await startedAs(session, "owner", "colleague")
        const north = actor.companyId("north")
        const { reply, me } = await profileIn(actor, north)
        expectRule(
          reply,
          me.id === id && me.impersonator?.id === actor.me.id,
          "профіль людини з `impersonator` — адміністратором",
        )
        // «Власник» може все, «Колега» — лише дивитись.
        expectError(
          await actor.client.send(RESOURCE_ENDPOINTS.create, {
            companyId: north,
            params: { resource: probe.resource },
            body: await bench.body(bench.mark()),
          }),
          "forbidden",
        )
        const again = () =>
          askTeam(session, impersonate, {
            actor,
            body: { userId: id, reason: uniqueMark() },
          })
        expectError(await again(), "conflict")
        const stop = () => askTeam(session, stopImpersonation, { actor })
        expectStatus(await stop(), 204)
        const back = await profileIn(actor, north)
        expectRule(
          back.reply,
          back.me.id === actor.me.id && !back.me.impersonator,
          "профіль самого адміністратора",
        )
        expectError(await stop(), "conflict")
        // Пароль адміністратор вводив до «Увійти як…»: у новій сесії він уже не діє.
        if (!missingReauth(session.driver))
          expectError(await again(), "reauth_required")
      })
    },
  },
  {
    id: "impersonation.company",
    title:
      "«Увійти як…» діє лише в компанії, де його почали: інша компанія людини — 403, у профілі її немає",
    norm: "RIGHTS-10.3",
    needs: BOTH,
    async run(session) {
      const [probe] = session.driver.resources
      if (!probe) throw new ConformanceSkip("ресурсів у драйвері немає")
      // «Глядач» працює в обох компаніях, типова в нього — «Південь».
      const actor = await startedAs(session, "owner", "viewer")
      const north = actor.companyId("north")
      const { reply, me } = await profileIn(actor)
      expectRule(
        reply,
        me.companyId === north &&
          me.companies.length === 1 &&
          me.companies[0]?.id === north,
        "лише компанію, де почали",
      )
      const south = actor.companyId("south")
      const { client } = actor
      expectError(
        await client.send(AUTH_ENDPOINTS.me, { companyId: south }),
        "forbidden",
      )
      expectError(
        await client.send(RESOURCE_ENDPOINTS.list, {
          companyId: south,
          params: { resource: probe.resource },
        }),
        "forbidden",
      )
    },
  },
  {
    id: "impersonation.denied",
    title:
      "під «Увійти як…» не змінити безпеки, email, доступів і налаштувань компанії: 403 `impersonation_forbidden`, хоч право людина має",
    norm: "RIGHTS-10.4",
    needs: [...BOTH, ...ROLE_ADDRESSES],
    async run(session) {
      const rights = await catalogRights(session)
      await withColleague(session, rights, async ({ id }) => {
        const actor = await startedAs(session, "owner", "colleague")
        await expectClosed(session, actor, id)
      })
    },
  },
  {
    id: "impersonation.journal",
    title:
      "журнал компанії знає, хто, в кого й чому зайшов, а зміну від імені людини підписує й адміністратором",
    norm: "RIGHTS-10.6",
    needs: [...BOTH, ...ROLE_ADDRESSES, AUDIT_ENDPOINTS.events],
    async run(session) {
      const [probe] = session.driver.resources
      if (!probe) throw new ConformanceSkip("ресурсів у драйвері немає")
      const bench = session.resource(probe)
      const { resource } = probe
      const target = await personId(session, "colleague")
      const rights = [`${resource}:read`, `${resource}:create`]
      await withColleague(session, rights, async () => {
        const reason = uniqueMark()
        const actor = await startedAs(session, "owner", "colleague", reason)
        const created = await actor.client.send(RESOURCE_ENDPOINTS.create, {
          companyId: actor.companyId("north"),
          params: { resource },
          body: await bench.body(bench.mark()),
        })
        expectStatus(created, 201)
        expectStatus(await askTeam(session, stopImpersonation, { actor }), 204)
        await eventOf(
          session,
          { action: "auth.impersonation_started" },
          (event) =>
            event.reason === reason &&
            event.actor.id === actor.me.id &&
            event.target?.id === target,
          `подію початку з причиною «${reason}», адміністратором і людиною`,
        )
        await eventOf(
          session,
          { action: "auth.impersonation_ended" },
          (event) =>
            event.actor.id === actor.me.id && event.target?.id === target,
          "подію завершення",
        )
        await eventOf(
          session,
          { targetType: resource, targetId: recordOf(created).id },
          (event) =>
            event.actor.id === target && event.impersonatedBy === actor.me.name,
          `подію від людини з \`impersonatedBy: ${actor.me.name}\``,
        )
      })
    },
  },
  {
    id: "impersonation.admin-lost",
    title:
      "адміністратора виведено на всіх пристроях чи заблоковано — робота від імені іншого теж закінчується (401)",
    norm: "RIGHTS-10.5",
    needs: [
      ...BOTH,
      SECURITY_ENDPOINTS.userAccess,
      SECURITY_ENDPOINTS.signOutUser,
      SECURITY_ENDPOINTS.blockUser,
      SECURITY_ENDPOINTS.unblockUser,
    ],
    async run(session) {
      const id = await personId(session, "manager")
      const { signOutUser, blockUser } = SECURITY_ENDPOINTS
      await withCleanup(
        session,
        async () => {
          for (const [endpoint, options] of [
            [signOutUser, {}],
            [blockUser, { body: { reason: uniqueMark() } }],
          ] as const) {
            const actor = await startedAs(session, "manager", "colleague")
            expectStatus(
              await changeTeam(session, endpoint, {
                params: { id },
                ...options,
              }),
              204,
            )
            expectError(
              await actor.client.send(AUTH_ENDPOINTS.me),
              "unauthenticated",
            )
          }
        },
        () => restoreAccess(session, "manager", id),
      )
    },
  },
] as const satisfies readonly Scenario[]
