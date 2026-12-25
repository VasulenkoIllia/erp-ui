/**
 * «Стеля» ролей (ADR-0032, ADR-0038): дати, змінити чи забрати можна лише те, що маєш сам, і в тому ж обсязі —
 * «Свої» чи «Усі».
 */
import { ROLE_ENDPOINTS, type Role } from "@/lib/roles"

import {
  ConformanceSkip,
  expectError,
  expectRule,
  expectSaved,
  expectStatus,
} from "./conformance-http"
import {
  uniqueMark,
  type ConformanceSession,
  type Scenario,
} from "./conformance-scenario"
import {
  askTeam,
  personId,
  readRights,
  ROLE_ADDRESSES,
  roleById,
  rolesOf,
  setRoles,
  triedRole,
  withColleague,
  withRole,
} from "./conformance-team"

const everyRight = ["*"]
/** Права, яких «Керівник» не має: усе разом, зміна одного ресурсу й увесь ресурс. */
const beyondManager = ({ driver }: ConformanceSession): string[][] => {
  const [probe] = driver.resources
  return [
    everyRight,
    ...(probe ? [[`${probe.resource}:update`], [`${probe.resource}:*`]] : []),
  ]
}

/** Роль така сама, як була: відмова нічого не змінила. */
async function expectSameRole(
  session: ConformanceSession,
  before: Role,
): Promise<void> {
  const { reply, role } = await roleById(session, before.id)
  expectRule(
    reply,
    role?.name === before.name &&
      JSON.stringify([...role.permissions].sort()) ===
        JSON.stringify([...before.permissions].sort()),
    `роль «${before.name}» без змін після відмови`,
  )
}

/** Зміна ресурсу драйвера, для якої каталог дає вибір «Свої / Усі»: `contacts:update`. */
async function ownChange(session: ConformanceSession): Promise<string> {
  const { resources } = await rolesOf(session)
  const names = session.driver.resources.map(({ resource }) => resource)
  const found = resources.find(
    ({ id, actions }) =>
      names.includes(id) &&
      actions.some((action) => action.id === "update" && action.own),
  )
  if (!found)
    throw new ConformanceSkip(
      "каталог прав не дає вибору «Свої / Усі» для зміни жодного ресурсу",
    )
  return `${found.id}:update`
}

export const CEILING_SCENARIOS = [
  {
    id: "roles.ceiling",
    title:
      "«стеля»: сильнішої за себе ролі не створити, не змінити, не видалити, не дати й не забрати (403)",
    norm: "RIGHTS-5.3",
    needs: ROLE_ADDRESSES,
    async run(session) {
      const manager = { person: "manager" } as const
      const id = await personId(session, "colleague")
      for (const permissions of beyondManager(session))
        expectError(
          await triedRole(
            session,
            { name: uniqueMark(), permissions },
            manager,
          ),
          "forbidden",
        )
      await withRole(session, readRights(session), async (weak) => {
        // Посилити свою ж роль команди — те саме, що дати ці права.
        for (const permissions of beyondManager(session))
          expectError(
            await askTeam(session, ROLE_ENDPOINTS.update, {
              ...manager,
              params: { id: weak.id },
              body: { permissions },
            }),
            "forbidden",
          )
        await expectSameRole(session, weak)
        await withColleague(session, everyRight, async (strong) => {
          const params = { id: strong.id }
          // Назва сильнішої ролі теж під «стелею»: перейменувати її на «Переглядач» — обдурити власника.
          for (const body of [{ name: uniqueMark() }, { permissions: [] }])
            expectError(
              await askTeam(session, ROLE_ENDPOINTS.update, {
                ...manager,
                params,
                body,
              }),
              "forbidden",
            )
          expectError(
            await askTeam(session, ROLE_ENDPOINTS.remove, {
              ...manager,
              params,
            }),
            "forbidden",
          )
          await expectSameRole(session, strong)
          const assign = (roles: string[]) =>
            askTeam(session, ROLE_ENDPOINTS.setUserRoles, {
              ...manager,
              params: { id },
              body: { roles },
            })
          expectError(await assign([weak.id]), "forbidden")
          expectStatus(await setRoles(session, id, [weak.id]), 204)
          expectError(await assign([weak.id, strong.id]), "forbidden")
        })
      })
    },
  },
  {
    id: "roles.ceiling-own",
    title:
      "хто має дію лише на «свої» записи, той дає лише «Свої»: «Усі» не дати й не забрати (403)",
    norm: "RIGHTS-5.4",
    needs: ROLE_ADDRESSES,
    async run(session) {
      const change = await ownChange(session)
      const colleague = { person: "colleague" } as const
      const rights = ["roles:read", "roles:update", `${change}:own`]
      await withRole(session, [change], async (wide) => {
        await withColleague(session, rights, async () => {
          const create = (permission: string) =>
            triedRole(
              session,
              { name: uniqueMark(), permissions: [permission] },
              colleague,
            )
          expectError(await create(change), "forbidden")
          expectSaved(await create(`${change}:own`))
          for (const permissions of [[`${change}:own`], []])
            expectError(
              await askTeam(session, ROLE_ENDPOINTS.update, {
                ...colleague,
                params: { id: wide.id },
                body: { permissions },
              }),
              "forbidden",
            )
          await expectSameRole(session, wide)
        })
      })
    },
  },
] as const satisfies readonly Scenario[]
