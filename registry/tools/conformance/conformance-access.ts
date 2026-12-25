/**
 * Доступ людини (ADR-0013, ADR-0034, ADR-0040, ADR-0041): хто може завершити її сесії, заблокувати чи
 * вилучити з компанії, що після цього перестає працювати й чому компанія не лишається без керівника.
 */
import { AUTH_ENDPOINTS, meSchema } from "@/lib/auth-core"
import type { Endpoint } from "@/lib/endpoints"
import { RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"
import {
  SECURITY_ENDPOINTS,
  type AdminSessionsPage,
} from "@/lib/security-policy"

import {
  ConformanceFailure,
  ConformanceSkip,
  expectError,
  expectFieldError,
  expectRule,
  expectStatus,
  listOf,
} from "./conformance-http"
import { ACCEPTING, acceptedPerson, missingMail } from "./conformance-joining"
import { listPeople } from "./conformance-people"
import {
  query,
  uniqueMark,
  type ConformanceSession,
  type Scenario,
  type SignedIn,
} from "./conformance-scenario"
import {
  CONFORMANCE_PEOPLE,
  type ConformancePersonKey,
} from "./conformance-seed"
import { projectEndpoints } from "./conformance-session"
import {
  accessOf,
  askTeam,
  changeTeam,
  personId,
  readRights,
  restoreAccess,
  withCleanup,
  withRole,
  type TeamCall,
} from "./conformance-team"

const {
  blockUser,
  unblockUser,
  signOutUser,
  resetFactors,
  removeFromCompany,
  sessions: listSessions,
  endSession,
} = SECURITY_ENDPOINTS

/** Дії над обліковим записом: один на всі компанії людини (ADR-0040). */
const ACCOUNT_ACTIONS: readonly Endpoint[] = [
  signOutUser,
  resetFactors,
  blockUser,
  unblockUser,
]

/** Дії проекту з цього переліку. */
const presentActions = (
  { driver }: ConformanceSession,
  actions: readonly Endpoint[],
) => projectEndpoints(driver, (endpoint) => actions.includes(endpoint))

/** Дія над людиною з причиною, як просить контракт. */
const actOn = (
  session: ConformanceSession,
  endpoint: Endpoint,
  id: string,
  call?: TeamCall,
) =>
  askTeam(session, endpoint, {
    ...call,
    params: { id },
    ...(endpoint.request ? { body: { reason: uniqueMark() } } : {}),
  })

/** Список першого ресурсу цією сесією: права сервер міг прочитати з бази в `/me`, а тут — з токена. */
async function listAs(
  session: ConformanceSession,
  { client }: SignedIn,
  companyId: string,
) {
  const [probe] = session.driver.resources
  if (!probe) return undefined
  return client.send(RESOURCE_ENDPOINTS.list, {
    companyId,
    params: { resource: probe.resource },
    record: probe.schema,
  })
}

/** Сесія скінчилась на кожній адресі, а не лише в профілі. */
async function expectSignedOut(
  session: ConformanceSession,
  person: SignedIn,
): Promise<void> {
  expectError(await person.client.send(AUTH_ENDPOINTS.me), "unauthenticated")
  const list = await listAs(session, person, person.companyId("north"))
  if (list) expectError(list, "unauthenticated")
}

/** Заблокована людина не входить; свій вхід проекту (SSO) відмовляє по-своєму, та ввійти теж не дає. */
async function expectNoSignIn(session: ConformanceSession): Promise<void> {
  const { email } = CONFORMANCE_PEOPLE.colleague
  if (!session.driver.signIn) {
    const { password } = session.driver
    const login = await session.guest().send(AUTH_ENDPOINTS.login, {
      body: { email, password },
    })
    expectError(login, "account_blocked")
    return
  }
  const isIn = await session.signIn("colleague").then(
    () => true,
    () => false,
  )
  if (isIn)
    throw new ConformanceFailure(
      `Вхід заблокованої людини ${email} (\`signIn\` драйвера): очікували відмову, а вона ввійшла`,
    )
}

/** Сесії людини, які бачить той, хто керує людьми компанії. */
async function sessionsOf(
  session: ConformanceSession,
  key: ConformancePersonKey,
  call?: TeamCall,
) {
  const { email } = CONFORMANCE_PEOPLE[key]
  const reply = await askTeam(session, listSessions, {
    ...call,
    query: query({ q: email }),
  })
  expectStatus(reply, 200)
  const { data } = reply.body as AdminSessionsPage
  return { reply, own: data.filter(({ user }) => user.email === email) }
}

export const ACCESS_SCENARIOS = [
  {
    id: "access.company",
    title: "людини іншої компанії немає: стан і кожна дія — 404",
    norm: "RIGHTS-6.2",
    needs: [SECURITY_ENDPOINTS.userAccess],
    async run(session) {
      const id = await personId(session, "stranger")
      const actions = presentActions(session, [
        SECURITY_ENDPOINTS.userAccess,
        ...ACCOUNT_ACTIONS,
        removeFromCompany,
      ])
      await withCleanup(
        session,
        async () => {
          for (const endpoint of actions)
            expectError(await actOn(session, endpoint, id), "not_found")
        },
        () => restoreAccess(session, "stranger", id, { company: "south" }),
      )
    },
  },
  {
    id: "access.self",
    title: "себе не заблокувати й не вилучити: 422 `userId: invalid`",
    norm: "RIGHTS-8.2",
    needs: [SECURITY_ENDPOINTS.userAccess, blockUser, unblockUser],
    async run(session) {
      // Не «Власник»: вада, що заблокує його, зупинила б решту перевірки.
      const { me } = await session.as("manager")
      await withCleanup(
        session,
        async () => {
          const actions = [blockUser, removeFromCompany]
          for (const endpoint of presentActions(session, actions))
            expectFieldError(
              await actOn(session, endpoint, me.id, { person: "manager" }),
              "userId",
              "invalid",
            )
        },
        () => restoreAccess(session, "manager", me.id),
      )
    },
  },
  {
    id: "access.ceiling",
    title:
      "сильнішої людини не заблокувати й не вилучити, а запису з іншої компанії не чіпати (403)",
    norm: "RIGHTS-8.1",
    needs: [SECURITY_ENDPOINTS.userAccess, blockUser, unblockUser],
    async run(session) {
      const manager = { person: "manager" } as const
      const denied = async (
        key: ConformancePersonKey,
        actions: readonly Endpoint[],
      ) => {
        const id = await personId(session, key)
        await withCleanup(
          session,
          async () => {
            const { reply, access } = await accessOf(session, id, manager)
            expectRule(
              reply,
              access.canManage !== true,
              "`canManage` не `true`: дію однаково відхилено",
            )
            for (const endpoint of presentActions(session, actions))
              expectError(
                await actOn(session, endpoint, id, manager),
                "forbidden",
              )
          },
          () => restoreAccess(session, key, id, manager),
        )
      }
      // У «Північ» глядач слабший за «Керівника», але його обліковий запис належить і «Південь».
      await denied("viewer", ACCOUNT_ACTIONS)
      await denied("owner", [...ACCOUNT_ACTIONS, removeFromCompany])
      const id = await personId(session, "owner")
      const { reply, access } = await accessOf(session, id, manager)
      expectRule(reply, access.canRemove !== true, "`canRemove` не `true`")
    },
  },
  {
    id: "access.block",
    title:
      "блокування — з причиною; сесії людини закінчуються, вхід — 403, після розблокування знову працює",
    norm: "RIGHTS-8.3",
    needs: [SECURITY_ENDPOINTS.userAccess, blockUser, unblockUser],
    async run(session) {
      const id = await personId(session, "colleague")
      const params = { id }
      await withCleanup(
        session,
        async () => {
          expectFieldError(
            await changeTeam(session, blockUser, {
              params,
              body: { reason: "" },
            }),
            "reason",
            "required",
          )
          const signedIn = await session.signIn("colleague")
          const reason = uniqueMark()
          const blocked = await changeTeam(session, blockUser, {
            params,
            body: { reason },
          })
          expectStatus(blocked, 204)
          const { reply, access } = await accessOf(session, id)
          expectRule(
            reply,
            access.status === "blocked" && access.blocked?.reason === reason,
            `стан blocked із причиною «${reason}»`,
          )
          await expectSignedOut(session, signedIn)
          await expectNoSignIn(session)
          expectStatus(await changeTeam(session, unblockUser, { params }), 204)
          await session.signIn("colleague")
        },
        () => restoreAccess(session, "colleague", id),
      )
    },
  },
  {
    id: "access.sign-out",
    title: "«Вийти на всіх пристроях» завершує кожну сесію людини",
    norm: "RIGHTS-8.4",
    needs: [signOutUser],
    async run(session) {
      const id = await personId(session, "colleague")
      const sessions = [
        await session.signIn("colleague"),
        await session.signIn("colleague"),
      ]
      session.forget("colleague")
      expectStatus(
        await changeTeam(session, signOutUser, { params: { id } }),
        204,
      )
      for (const signedIn of sessions) await expectSignedOut(session, signedIn)
      await session.signIn("colleague")
    },
  },
  {
    id: "access.sessions",
    title:
      "сесії — лише людей своєї компанії: чужої не завершити (404), сильнішого за себе — теж (403)",
    norm: "RIGHTS-8.5",
    needs: [listSessions, endSession],
    async run(session) {
      const end = (id: string, call?: TeamCall) =>
        askTeam(session, endSession, { ...call, params: { id } })
      // Щойно ввійшли обоє: їхні сесії є в списку, хоч би скільки їх там було.
      await session.signIn("stranger")
      await session.signIn("owner")
      const south = await sessionsOf(session, "stranger", { company: "south" })
      const [foreign] = south.own
      if (!foreign)
        return expectRule(south.reply, false, "сесію людини, що щойно ввійшла")
      const north = await sessionsOf(session, "stranger")
      expectRule(
        north.reply,
        north.own.length === 0,
        "список без сесій людини іншої компанії",
      )
      expectError(await end(foreign.id), "not_found")
      const manager = { person: "manager" } as const
      const { reply, own } = await sessionsOf(session, "owner", manager)
      const [stronger] = own
      if (!stronger)
        return expectRule(reply, false, "сесію людини, що щойно ввійшла")
      // Сервер із вадою міг завершити саме ту сесію, якою йдуть решта сценаріїв.
      session.forget("owner")
      expectError(await end(stronger.id, manager), "forbidden")
    },
  },
  {
    id: "access.remove",
    title:
      "вилучена людина втрачає компанію: її немає серед людей, а записи компанії для неї — 403",
    norm: "RIGHTS-8.8",
    needs: [SECURITY_ENDPOINTS.userAccess, removeFromCompany, ...ACCEPTING],
    missing: missingMail,
    async run(session) {
      const colleague = await personId(session, "colleague")
      const { access } = await accessOf(session, colleague)
      // Немає поля — кнопки в інтерфейсі немає: сервер цього не вміє й так каже.
      if (access.canRemove === undefined)
        throw new ConformanceSkip("сервер не віддає `canRemove`")
      await withRole(session, readRights(session), async (role) => {
        const person = await acceptedPerson(session, [role.id])
        const params = { id: person.me.id }
        const north = person.companyId("north")
        const before = await listAs(session, person, north)
        if (before) expectStatus(before, 200)
        // Проект, що вважає щойно зроблений вхід підтвердженням, уже сказав це в `skip`.
        if (!session.driver.skip?.["admin.reauth"]) {
          const actor = await session.signIn("owner")
          expectError(
            await askTeam(session, removeFromCompany, { actor, params }),
            "reauth_required",
          )
        }
        expectStatus(
          await changeTeam(session, removeFromCompany, { params }),
          204,
        )
        expectError(
          await askTeam(session, SECURITY_ENDPOINTS.userAccess, { params }),
          "not_found",
        )
        expectError(
          await changeTeam(session, removeFromCompany, { params }),
          "not_found",
        )
        const profile = await person.client.send(AUTH_ENDPOINTS.me)
        expectStatus(profile, 200)
        expectRule(
          profile,
          meSchema.parse(profile.body).companies.length === 0,
          "профіль без жодної компанії, але з чинною сесією",
        )
        const inside = await person.client.send(AUTH_ENDPOINTS.me, {
          companyId: north,
        })
        expectError(inside, "forbidden")
        const after = await listAs(session, person, north)
        if (after) expectError(after, "forbidden")
        if (!session.driver.people) return
        // За адресою, а не за `id`: за `id` довідник віддає й вилучену людину, щоб записи мали її ім'я.
        const search = query({ q: person.me.email })
        const found = await listPeople(session, { query: search })
        expectStatus(found, 200)
        expectRule(found, listOf(found).total === 0, "порожній список людей")
      })
    },
  },
] as const satisfies readonly Scenario[]
